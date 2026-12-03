import mongoose from "mongoose";
import promoModel from "../models/promoModel.js";
import roomModel from "../models/roomModel.js";
import { evaluatePromo, normaliseCode, promoConditions, promoSummary } from "../utils/promo.js";

const DAY = 24*60*60*1000;
const parseDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s)) ? new Date(`${s}T00:00:00Z`) : null;

// small in-memory throttle so codes cannot be guessed: 30 checks per 10 minutes per address
const hits = new Map();
const throttled = (ip) => {
    const now = Date.now();
    const recent = (hits.get(ip) || []).filter(t => now - t < 10*60*1000);
    recent.push(now);
    hits.set(ip,recent);
    return recent.length > 30;
}

// public: does this code work for this stay?  body: {code, items:[{id,quantity}], checkIn, checkOut}
const validatePromo = async (req,res) => {
    try {
        if (throttled(req.ip)) return res.status(429).json({success:false,message:"Too many attempts. Please try again in a few minutes."})
        const code = normaliseCode(req.body.code);
        if (!code) return res.json({success:false,message:"Please enter a promo code"})

        const checkIn = parseDay(req.body.checkIn), checkOut = parseDay(req.body.checkOut);
        if (!checkIn || !checkOut || checkOut <= checkIn) return res.json({success:false,message:"Please choose your dates first"})
        const nights = Math.round((checkOut - checkIn)/DAY);

        const items = Array.isArray(req.body.items) ? req.body.items : [];
        const ids = items.map(i => i.id).filter(id => mongoose.isValidObjectId(id));
        const rooms = await roomModel.find({_id:{$in:ids}},"price");
        let nightly = 0;
        for (const item of items) {
            const room = rooms.find(r => String(r._id) === String(item.id));
            const quantity = Number(item.quantity);
            if (room && Number.isInteger(quantity) && quantity > 0) nightly += room.price * quantity;
        }
        const subtotal = nightly * nights;
        if (subtotal <= 0) return res.json({success:false,message:"Choose a room first, then apply your code"})

        const promo = await promoModel.findOne({code});
        const result = evaluatePromo(promo,{subtotal,nights});
        if (!result.ok) return res.json({success:false,message:result.message})
        res.json({success:true,code:promo.code,label:promo.description || promoSummary(promo),summary:promoSummary(promo),subtotal,discount:result.discount,total:result.total})
    } catch (error) {
        console.log(error);
        res.json({success:false,message:"Could not check that code. Please try again."})
    }
}

/* ---------------- admin ---------------- */

// reads and checks the form fields; returns {error} or {fields}
const readFields = (body,{isNew}) => {
    const f = {};
    if (isNew) {
        f.code = normaliseCode(body.code);
        if (f.code.length < 3 || f.code.length > 20) return {error:"The code must be 3 to 20 letters or numbers"}
    }
    f.description = String(body.description ?? "").trim().slice(0,80);
    f.type = body.type;
    if (!["percent","amount"].includes(f.type)) return {error:"Choose a percentage or a fixed amount"}
    f.value = Number(body.value);
    if (!Number.isFinite(f.value) || f.value <= 0) return {error:"Enter a discount greater than zero"}
    if (f.type === "percent" && f.value > 100) return {error:"A percentage cannot be more than 100"}
    f.value = Math.round(f.value*100)/100;
    f.minAmount = Math.max(0,Number(body.minAmount) || 0);
    f.minNights = Math.max(0,Math.floor(Number(body.minNights) || 0));
    f.maxUses = Math.max(0,Math.floor(Number(body.maxUses) || 0));
    f.startsAt = body.startsAt ? parseDay(body.startsAt) : null;
    f.expiresAt = body.expiresAt ? parseDay(body.expiresAt) : null;
    if (body.startsAt && !f.startsAt) return {error:"The start date is not valid"}
    if (body.expiresAt && !f.expiresAt) return {error:"The end date is not valid"}
    if (f.expiresAt) f.expiresAt = new Date(+f.expiresAt + DAY - 1);      // valid through the end of that day
    if (f.startsAt && f.expiresAt && f.expiresAt < f.startsAt) return {error:"The end date must be after the start date"}
    f.active = body.active === undefined ? true : !!body.active;
    return {fields:f}
}

const listPromos = async (req,res) => {
    try {
        const data = await promoModel.find({}).sort({createdAt:-1});
        res.json({success:true,data:data.map(p => ({...p.toObject(),summary:promoSummary(p),conditions:promoConditions(p)}))})
    } catch (error) {
        console.log(error);
        res.json({success:false,message:"Error"})
    }
}

const addPromo = async (req,res) => {
    try {
        const {error,fields} = readFields(req.body,{isNew:true});
        if (error) return res.json({success:false,message:error})
        if (await promoModel.exists({code:fields.code})) return res.json({success:false,message:`The code ${fields.code} already exists`})
        await promoModel.create(fields);
        res.json({success:true,message:`Promo code ${fields.code} created`})
    } catch (error) {
        console.log(error);
        res.json({success:false,message:"Could not create the promo code"})
    }
}

const updatePromo = async (req,res) => {
    try {
        if (!mongoose.isValidObjectId(req.body.id)) return res.json({success:false,message:"Invalid request"})
        const {error,fields} = readFields(req.body,{isNew:false});
        if (error) return res.json({success:false,message:error})
        const promo = await promoModel.findByIdAndUpdate(req.body.id,fields);
        if (!promo) return res.json({success:false,message:"Promo code not found"})
        res.json({success:true,message:"Promo code updated"})
    } catch (error) {
        console.log(error);
        res.json({success:false,message:"Could not update the promo code"})
    }
}

// quick on/off switch from the list
const togglePromo = async (req,res) => {
    try {
        const {id,active} = req.body;
        if (!mongoose.isValidObjectId(id) || typeof active !== "boolean") return res.json({success:false,message:"Invalid request"})
        await promoModel.findByIdAndUpdate(id,{active});
        res.json({success:true,message:active ? "Promo code switched on" : "Promo code switched off"})
    } catch (error) {
        console.log(error);
        res.json({success:false,message:"Error"})
    }
}

const removePromo = async (req,res) => {
    try {
        if (!mongoose.isValidObjectId(req.body.id)) return res.json({success:false,message:"Invalid request"})
        await promoModel.findByIdAndDelete(req.body.id);
        res.json({success:true,message:"Promo code deleted"})
    } catch (error) {
        console.log(error);
        res.json({success:false,message:"Error"})
    }
}

export {validatePromo,listPromos,addPromo,updatePromo,togglePromo,removePromo}
