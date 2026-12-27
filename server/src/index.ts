
import "dotenv/config";import express from "express";import cors from "cors";import {initDb,seedData} from "./db.js";import {authRouter,requireAuth} from "./auth.js";import {commerceRouter} from "./commerce.js";import {handleMcp} from "./mcp.js";import {runAgent} from "./agent.js";
if(process.env.NODE_ENV==="production"&&!process.env.JWT_SECRET)throw new Error("JWT_SECRET must be configured in production");
const app=express();app.use(cors({origin:process.env.WEB_ORIGIN?.split(",")||true}));app.use(express.json({limit:"1mb"}));
app.get("/health",(_req,res)=>res.json({ok:true,service:"twiggy-genie-api"}));
app.use("/api/auth",authRouter);app.use("/api",commerceRouter);
app.post("/api/chat",requireAuth,async(req,res)=>{try{const {message,history=[]}=req.body||{};if(typeof message!=="string"||!message.trim())return res.status(400).json({error:"message is required"});
 const out=await runAgent(message.trim(),(req as any).user,Array.isArray(history)?history:[]);res.json(out);
 }catch(e:any){console.error(e);res.status(502).json({error:"Agent request failed",detail:e.message})}});
app.all("/mcp",requireAuth,async(req,res)=>{try{await handleMcp(req,res)}catch(e:any){console.error("MCP error",e);if(!res.headersSent)res.status(500).json({error:"MCP request failed"})}});
const port=Number(process.env.PORT)||4000;
initDb().then(seedData).then(()=>app.listen(port,()=>console.log(`Twiggy API listening on ${port}`))).catch(e=>{console.error("Startup failed",e);process.exit(1)});
