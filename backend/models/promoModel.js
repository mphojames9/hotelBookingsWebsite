import mongoose from "mongoose";

// A promo code guests can enter at checkout. Created and managed in the admin panel.
const promoSchema = new mongoose.Schema({
    code:{type:String,required:true,unique:true,uppercase:true,trim:true},
    description:{type:String,default:""},           // shown to the guest when the code is applied
    type:{type:String,enum:["percent","amount"],required:true},
    value:{type:Number,required:true},               // percent (1-100) or a rand amount
    minAmount:{type:Number,default:0},               // booking total must be at least this (before the discount)
    minNights:{type:Number,default:0},               // stay must be at least this many nights
    maxUses:{type:Number,default:0},                 // 0 = unlimited
    usedCount:{type:Number,default:0},               // counted when a booking using the code is paid
    startsAt:{type:Date,default:null},
    expiresAt:{type:Date,default:null},
    active:{type:Boolean,default:true},
    createdAt:{type:Date,default:Date.now}
})

const promoModel = mongoose.models.promo || mongoose.model("promo",promoSchema);
export default promoModel;
