import express from "express";
import { validatePromo,listPromos,addPromo,updatePromo,togglePromo,removePromo } from "../controllers/promoController.js";
import { adminMiddleware } from "../middleware/auth.js";

const promoRouter = express.Router();

promoRouter.post("/validate",validatePromo);                       // guests check a code at checkout
promoRouter.get("/list",adminMiddleware,listPromos);
promoRouter.post("/add",adminMiddleware,addPromo);
promoRouter.post("/update",adminMiddleware,updatePromo);
promoRouter.post("/toggle",adminMiddleware,togglePromo);
promoRouter.post("/remove",adminMiddleware,removePromo);

export default promoRouter;
