import { Document, Schema, model, models } from "mongoose";

interface IInstallment extends Document {
  transaction_id?: string;
  payment_status?: string;
  paid_at?: string;
  amount?: number;
  currency?: string;
  description?: string;
  cus_name?: string;
  member?: string;
  created_by?: string;
  account?: string;
  method?: string;
  month?: number;
  year?: number;
  day?: number;
  status?: string;
  isPaid:boolean;
  date?: string;
  created_at?: string;
  updated_at?: string;
}

const installmentSchema = new Schema(
  {
    transaction_id: { type: String, required: false },
    payment_status: { type: String, default: "unpaid", enum: ["unpaid", "paid"] },
    paid_at: { type: String, required: false },
    amount: { type: Number, required: false },
    currency: { type: String, default: 'BDT' },
    description: { type: String, },
    cus_name: { type: String },
    month: { type: Number, min: 1, max: 12 },
    year: { type: Number, min: 2000 },
    day: { type: Number, min: 1, max: 31 },
    status: { type: String, default: "regular", enum: ["regular", "due", "advance"] },
    isPaid:{type:Boolean,default:'true'},
    date: { type: String },
    method: { type: String, default: 'aamarpay' },
    member: { type: Schema.Types.ObjectId, ref: "Member" },
    created_by: { type: Schema.Types.ObjectId, ref: "Member" },
    updated_by: { type: Schema.Types.ObjectId, ref: "Member" },
    account: { type: Schema.Types.ObjectId, ref: "Account" },
  },
  { timestamps: { createdAt: "created_at", updatedAt: "updated_at" } }
);

installmentSchema.index({ member: 1, month: 1, year: 1 }, { unique: true, sparse: true });

export const Installment =
  models.Installment || model("Installment", installmentSchema);
export type InstallmentDoc = IInstallment;
export default Installment;
