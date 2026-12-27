
import {Router,Request,Response} from "express";import {randomUUID,createHash} from "node:crypto";import {pool} from "./db.js";import {requireAuth} from "./auth.js";import {isDishEligible} from "./policy.js";
const uid=(req:Request)=>(req as any).user.id;
const norm=(a:string[])=>new Set((a||[]).map(x=>String(x).toLowerCase().replace(/[^a-z0-9_]/g,"")));
function dietAllowed(d:any,diet:string){if(diet==="veg")return d.veg_type==="veg";if(diet==="jain")return d.veg_type==="veg"&&d.jain_friendly===true;if(diet==="eggetarian")return d.veg_type!=="nonveg";return true}
function safeDish(d:any,u:any){return isDishEligible(d,u).eligible}
export function estimateDeliveryEta(prep:number,restaurant:any,user:any){const hav=(a:number,b:number,c:number,d:number)=>{const r=Math.PI/180,dl=(c-a)*r,dg=(d-b)*r,x=Math.sin(dl/2)**2+Math.cos(a*r)*Math.cos(c*r)*Math.sin(dg/2)**2;return 6371*2*Math.atan2(Math.sqrt(x),Math.sqrt(1-x))};
 const coords=String(user.address||"").match(/(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)/);const km=coords?hav(restaurant.lat,restaurant.lng,+coords[1],+coords[2]):5;
 return Math.max(1,Math.ceil(prep+km/(Number(process.env.DEFAULT_DELIVERY_SPEED_KMPH)||20)*60));
}
async function cartData(userId:string){const q=await pool.query(`SELECT ci.dish_id,ci.quantity,d.name,d.price,d.allergens,d.veg_type,d.jain_friendly,d.prep_minutes,d.restaurant_id,r.name restaurant_name,r.city,r.lat,r.lng,r.is_open
 FROM cart_items ci JOIN dishes d ON d.id=ci.dish_id JOIN restaurants r ON r.id=d.restaurant_id WHERE ci.user_id=$1 ORDER BY ci.id`,[userId]);return q.rows}
export async function searchRestaurants(user:any,filters:any={}){
 const q=await pool.query(`SELECT r.* FROM restaurants r WHERE r.city=$1
  AND ($2::text IS NULL OR r.cuisine ILIKE '%'||$2||'%')
  AND ($3::numeric IS NULL OR r.rating >= $3)
  AND ($4::boolean IS NULL OR r.is_open=$4) ORDER BY r.rating DESC`,
 [filters.city||user.city,filters.cuisine||null,filters.min_rating??null,filters.open_only===undefined?true:filters.open_only]);
 const out:any[]=[];
 for(const r of q.rows){
  const d=await pool.query("SELECT * FROM dishes WHERE restaurant_id=$1 AND ($2::int IS NULL OR price<=$2) AND ($3::boolean IS NULL OR ($3=true AND veg_type='veg') OR ($3=false AND veg_type<>'veg'))",[r.id,filters.max_price??null,filters.veg_only??null]);
  const eligible=d.rows.filter(x=>safeDish(x,user));
  if(!eligible.length)continue;
  const minPrice=Math.min(...eligible.map(x=>x.price)),prep=Math.min(...eligible.map(x=>x.prep_minutes));
  const deliveryEta=estimateDeliveryEta(prep,r,user);
  if(filters.max_eta!==undefined&&deliveryEta>Number(filters.max_eta))continue;
  out.push({...r,dish_count:eligible.length,min_price:minPrice,delivery_eta_minutes:deliveryEta});
 }
 return out;
}
export async function getMenu(restaurantId:string,user:any){const r=await pool.query("SELECT * FROM restaurants WHERE id=$1",[restaurantId]);if(!r.rowCount)throw Error("Restaurant not found");
 const q=await pool.query("SELECT * FROM dishes WHERE restaurant_id=$1 ORDER BY rating DESC",[restaurantId]);
 return {restaurant:r.rows[0],dishes:q.rows.map(d=>({...d,eligible:safeDish(d,user),ineligibility_reason:!safeDish(d,user)?(!dietAllowed(d,user.diet)?"Dietary restriction":"Allergen restriction"):null}))};
}
export async function addToCart(user:any,dishId:string,quantity=1){if(!Number.isInteger(quantity)||quantity<1||quantity>50)throw Error("Quantity must be between 1 and 50");
 const q=await pool.query("SELECT d.*,r.is_open FROM dishes d JOIN restaurants r ON r.id=d.restaurant_id WHERE d.id=$1",[dishId]);if(!q.rowCount)throw Error("Dish not found");
 const d=q.rows[0];if(!d.is_open)throw Error("This restaurant is closed and cannot accept orders");if(!safeDish(d,user))throw Error("Safety block: dish violates your diet or allergen profile");
 const existing=await cartData(user.id);if(existing.length&&existing.some(x=>x.restaurant_id!==d.restaurant_id))throw Error("One restaurant per cart. Clear the cart before adding from another restaurant.");
 await pool.query("INSERT INTO cart_items(user_id,dish_id,quantity) VALUES($1,$2,$3) ON CONFLICT(user_id,dish_id) DO UPDATE SET quantity=cart_items.quantity+EXCLUDED.quantity",[user.id,dishId,quantity]);
 return viewCart(user);
}
export async function viewCart(user:any){const items=await cartData(user.id);const total=items.reduce((s,x)=>s+x.price*x.quantity,0);
 const etaValue=items.length?estimateDeliveryEta(Math.max(...items.map(x=>x.prep_minutes)),items[0],user):0;
 return {items,total,delivery_eta_minutes:etaValue,budget:user.default_budget,within_budget:total<=user.default_budget};
}
export async function setCartQuantity(user:any,dishId:string,quantity:number){
 if(!Number.isInteger(quantity)||quantity<1||quantity>50)throw Error("Quantity must be between 1 and 50");
 const q=await pool.query("UPDATE cart_items SET quantity=$3 WHERE user_id=$1 AND dish_id=$2 RETURNING dish_id",[user.id,dishId,quantity]);
 if(!q.rowCount)throw Error("That dish is not in your cart");
 return viewCart(user);
}
export async function previewOrder(user:any){const cart=await viewCart(user);if(!cart.items.length)throw Error("Your cart is empty");
 if(!user.address)throw Error("Please add a delivery address to your profile before ordering");
 const closed=cart.items.find((x:any)=>!x.is_open);if(closed)throw Error("Restaurant is closed");
 const unsafe=cart.items.find((x:any)=>!safeDish(x,user));if(unsafe)throw Error("Safety block: cart contains an ineligible dish");
 const fingerprint=createHash("sha256").update(JSON.stringify(cart.items.map((x:any)=>[x.dish_id,x.quantity]).sort())).digest("hex");
 const confirmationId=randomUUID();await pool.query("INSERT INTO order_confirmations(id,user_id,cart_fingerprint,total,expires_at) VALUES($1,$2,$3,$4,NOW()+INTERVAL '10 minutes')",[confirmationId,user.id,fingerprint,cart.total]);
 return {confirmation_id:confirmationId,expires_in_seconds:600,items:cart.items,total:cart.total,delivery_eta_minutes:cart.delivery_eta_minutes,delivery_address:user.address,requires_explicit_yes:true,high_value_confirmation_required:cart.total>2000};
}
export async function placeOrder(user:any,confirmationId:string,userConfirmed=false,highValueConfirmed=false){const client=await pool.connect();try{await client.query("BEGIN");
 const conf=await client.query("SELECT * FROM order_confirmations WHERE id=$1 AND user_id=$2 AND used_at IS NULL AND expires_at>NOW() FOR UPDATE",[confirmationId,user.id]);
 if(!conf.rowCount)throw Error("Invalid, expired or already-used confirmation ID. Preview the order again.");
 const cart=await cartData(user.id);if(!cart.length)throw Error("Your cart is empty");
 const total=cart.reduce((s,x)=>s+x.price*x.quantity,0);const fingerprint=createHash("sha256").update(JSON.stringify(cart.map((x:any)=>[x.dish_id,x.quantity]).sort())).digest("hex");
 if(fingerprint!==conf.rows[0].cart_fingerprint||total!==Number(conf.rows[0].total))throw Error("Cart changed after preview. Preview the order again.");
 if(!userConfirmed)throw Error("Explicit user confirmation is required before placing an order.");
 if(total>2000&&!highValueConfirmed)throw Error("Orders above ₹2,000 require a separate explicit high-value confirmation.");
 for(const d of cart){if(!d.is_open||!safeDish(d,user))throw Error("Cart failed a final safety check");}
 const etaValue=estimateDeliveryEta(Math.max(...cart.map((x:any)=>x.prep_minutes)),cart[0],user);const orderId=randomUUID();
 await client.query("INSERT INTO orders(id,user_id,status,total,delivery_eta_minutes,delivery_address) VALUES($1,$2,'PLACED',$3,$4,$5)",[orderId,user.id,total,etaValue,user.address]);
 for(const d of cart)await client.query("INSERT INTO order_items(order_id,dish_id,name,quantity,unit_price) VALUES($1,$2,$3,$4,$5)",[orderId,d.dish_id,d.name,d.quantity,d.price]);
 await client.query("UPDATE order_confirmations SET used_at=NOW() WHERE id=$1",[confirmationId]);await client.query("DELETE FROM cart_items WHERE user_id=$1",[user.id]);await client.query("COMMIT");return {order_id:orderId,status:"PLACED",total,delivery_eta_minutes:etaValue};
 }catch(e){await client.query("ROLLBACK");throw e}finally{client.release()}}
export async function trackOrder(user:any,orderId:string){const q=await pool.query("SELECT * FROM orders WHERE id=$1 AND user_id=$2",[orderId,user.id]);if(!q.rowCount)throw Error("Order not found");
 const order=q.rows[0];const age=(Date.now()-new Date(order.created_at).getTime())/1000;const stages=["PLACED","ACCEPTED","PREPARING","OUT_FOR_DELIVERY","DELIVERED"];const idx=Math.min(stages.length-1,Math.floor(age/20));if(stages[idx]!==order.status){await pool.query("UPDATE orders SET status=$1 WHERE id=$2",[stages[idx],orderId]);order.status=stages[idx]}
 return order;
}
export async function cancelOrder(user:any,orderId:string){const q=await pool.query("UPDATE orders SET status='CANCELLED' WHERE id=$1 AND user_id=$2 AND status IN ('PLACED','ACCEPTED') RETURNING *",[orderId,user.id]);if(!q.rowCount)throw Error("Order cannot be cancelled (not found or already preparing).");return q.rows[0]}
export const commerceRouter=Router();commerceRouter.use(requireAuth);
commerceRouter.get("/restaurants",async(req,res)=>{try{res.json({restaurants:await searchRestaurants((req as any).user,req.query)})}catch(e:any){res.status(400).json({error:e.message})}});
commerceRouter.get("/restaurants/:id/menu",async(req,res)=>{try{res.json(await getMenu(req.params.id,(req as any).user))}catch(e:any){res.status(404).json({error:e.message})}});
commerceRouter.post("/cart/items",async(req,res)=>{try{const {dish_id,quantity=1}=req.body;res.json(await addToCart((req as any).user,dish_id,quantity))}catch(e:any){res.status(400).json({error:e.message})}});
commerceRouter.get("/cart",async(req,res)=>res.json(await viewCart((req as any).user)));
commerceRouter.delete("/cart",async(req,res)=>{await pool.query("DELETE FROM cart_items WHERE user_id=$1",[uid(req)]);res.json({ok:true})});
commerceRouter.post("/orders/preview",async(req,res)=>{try{res.json(await previewOrder((req as any).user))}catch(e:any){res.status(400).json({error:e.message})}});
commerceRouter.post("/orders",async(req,res)=>{try{res.status(201).json(await placeOrder((req as any).user,req.body.confirmation_id,req.body.user_confirmed===true,req.body.user_confirmed_high_value===true))}catch(e:any){res.status(400).json({error:e.message})}});
commerceRouter.get("/orders/:id",async(req,res)=>{try{res.json(await trackOrder((req as any).user,req.params.id))}catch(e:any){res.status(404).json({error:e.message})}});
commerceRouter.post("/orders/:id/cancel",async(req,res)=>{try{res.json(await cancelOrder((req as any).user,req.params.id))}catch(e:any){res.status(400).json({error:e.message})}});
