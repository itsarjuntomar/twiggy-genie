
import {Router,Request,Response,NextFunction} from "express";
import jwt from "jsonwebtoken";import {randomUUID, randomBytes, scryptSync,timingSafeEqual} from "node:crypto";
import {pool} from "./db.js";
const secret=()=>process.env.JWT_SECRET||"local-development-secret-change-me";
const hash=(p:string,salt:string)=>scryptSync(p,salt,64).toString("hex");
const verify=(p:string,h:string,salt:string)=>{const a=Buffer.from(hash(p,salt),"hex"),b=Buffer.from(h,"hex");return a.length===b.length&&timingSafeEqual(a,b)};
export function tokenFor(user:any){return jwt.sign({sub:user.id},secret(),{expiresIn:"7d"})}
export async function requireAuth(req:Request,res:Response,next:NextFunction){
 try{const raw=req.headers.authorization?.replace(/^Bearer\s+/i,"");if(!raw) return res.status(401).json({error:"Bearer token required"});
 const payload=jwt.verify(raw,secret()) as jwt.JwtPayload;const q=await pool.query("SELECT id,name,email,city,address,diet,allergens,default_budget FROM users WHERE id=$1",[payload.sub]);
 if(!q.rowCount)return res.status(401).json({error:"User not found"});(req as any).user=q.rows[0];next();
 }catch{return res.status(401).json({error:"Invalid or expired token"})}
}
export const authRouter=Router();
authRouter.post("/signup",async(req:Request,res:Response)=>{
 try{const {name,email,password,city,address="",diet="veg",allergens=[],default_budget=500}=req.body||{};
 if(!name||!email||!password||!city)return res.status(400).json({error:"name, email, password and city are required"});
 if(String(password).length<8)return res.status(400).json({error:"Password must be at least 8 characters"});
 if(!["veg","nonveg","jain","eggetarian"].includes(diet)||!Array.isArray(allergens)||!Number.isFinite(Number(default_budget))||Number(default_budget)<0)return res.status(400).json({error:"Invalid profile fields"});
 const id=randomUUID();const salt=randomBytes(16).toString("hex");const q=await pool.query("INSERT INTO users(id,name,email,password_hash,password_salt,city,address,diet,allergens,default_budget) VALUES($1,$2,LOWER($3),$4,$5,$6,$7,$8,$9,$10) RETURNING id,name,email,city,address,diet,allergens,default_budget",
 [id,name,email,hash(password,salt),salt,city,address,diet,allergens.map((x:string)=>String(x).toLowerCase()),default_budget]);
 const user=q.rows[0];res.status(201).json({token:tokenFor(user),user});
 }catch(e:any){res.status(e.code==="23505"?409:500).json({error:e.code==="23505"?"Email already registered":"Signup failed"})}
});
authRouter.post("/login",async(req,res)=>{const {email,password}=req.body||{};const q=await pool.query("SELECT id,name,email,password_hash,password_salt,city,address,diet,allergens,default_budget FROM users WHERE email=LOWER($1)",[email||""]);
 if(!q.rowCount||!verify(String(password||""),q.rows[0].password_hash,q.rows[0].password_salt))return res.status(401).json({error:"Invalid email or password"});
 const {password_hash,password_salt,...user}=q.rows[0];res.json({token:tokenFor(user),user});
});
authRouter.get("/me",requireAuth,(req,res)=>res.json({user:(req as any).user}));
authRouter.patch("/me",requireAuth,async(req,res)=>{const u=(req as any).user;const b=req.body||{};
 const allowed=["name","city","address","diet","allergens","default_budget"];const vals=allowed.filter(k=>b[k]!==undefined);
 if(!vals.length)return res.status(400).json({error:"No profile fields supplied"});
 if(b.diet&&!["veg","nonveg","jain","eggetarian"].includes(b.diet))return res.status(400).json({error:"Invalid diet"});
 const sets=vals.map((k,i)=>`${k}=$${i+2}`).join(",");const args=vals.map(k=>k==="allergens"?b[k].map((x:string)=>String(x).toLowerCase()):b[k]);
 const q=await pool.query(`UPDATE users SET ${sets} WHERE id=$1 RETURNING id,name,email,city,address,diet,allergens,default_budget`,[u.id,...args]);res.json({user:q.rows[0]});
});
