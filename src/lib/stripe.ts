import "server-only";
import Stripe from "stripe";
import { env } from "./env";

export const stripe = env.stripeSecret ? new Stripe(env.stripeSecret) : null;
