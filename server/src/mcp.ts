
import {McpServer} from "@modelcontextprotocol/sdk/server/mcp.js";
import {StreamableHTTPServerTransport} from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import {z} from "zod";import {Request,Response} from "express";
import {addToCart,cancelOrder,getMenu,placeOrder,previewOrder,searchRestaurants,trackOrder,viewCart} from "./commerce.js";
export async function handleMcp(req:Request,res:Response){
 const user=(req as any).user;
 const server=new McpServer({name:"twiggy-mcp-server",version:"1.0.0"});
 const result=(fn:(args:any)=>Promise<any>)=>async(args:any)=>{try{return {content:[{type:"text" as const,text:JSON.stringify(await fn(args))}]}}catch(e:any){return {isError:true,content:[{type:"text" as const,text:e.message}]}}};
 server.tool("search_restaurants","Search restaurants in your city with optional cuisine and rating filters.",{city:z.string().optional(),cuisine:z.string().optional(),min_rating:z.number().min(0).max(5).optional(),open_only:z.boolean().optional(),veg_only:z.boolean().optional(),max_price:z.number().int().positive().optional(),max_eta:z.number().int().positive().optional()},result((a:any)=>searchRestaurants(user,a)));
 server.tool("get_menu","Get a restaurant menu with user-specific diet and allergen eligibility.",{restaurant_id:z.string()},result((a:any)=>getMenu(a.restaurant_id,user)));
 server.tool("add_to_cart","Add an eligible dish to the authenticated user's cart.",{dish_id:z.string(),quantity:z.number().int().min(1).max(50).default(1)},result((a:any)=>addToCart(user,a.dish_id,a.quantity)));
 server.tool("view_cart","View the current user's cart and delivery estimate.",{},result(()=>viewCart(user)));
 server.tool("preview_order","Create an expiring confirmation ID and show the exact order total before ordering.",{},result(()=>previewOrder(user)));
 server.tool("place_order","Place an order using a valid preview confirmation ID. Set user_confirmed only after the user explicitly says yes; set explicit_high_value_confirmation only after the separate high-value confirmation above ₹2,000.",{confirmation_id:z.string().uuid(),user_confirmed:z.boolean(),explicit_high_value_confirmation:z.boolean().default(false)},result((a:any)=>placeOrder(user,a.confirmation_id,a.user_confirmed,a.explicit_high_value_confirmation)));
 server.tool("track_order","Track an order belonging to the authenticated user.",{order_id:z.string().uuid()},result((a:any)=>trackOrder(user,a.order_id)));
 server.tool("cancel_order","Cancel an order if it has not entered preparation.",{order_id:z.string().uuid()},result((a:any)=>cancelOrder(user,a.order_id)));
 const transport=new StreamableHTTPServerTransport({sessionIdGenerator:undefined});
 await server.connect(transport);
 await transport.handleRequest(req,res,req.body);
}
