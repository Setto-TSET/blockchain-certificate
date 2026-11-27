import { dispatch } from "../src/routes";

// The single Vercel function (Hobby plan: max 12 per deployment). /api/<anything> lands here and is
// dispatched to src/routes/<anything>.ts; URLs, methods and responses are unchanged.
export const GET = dispatch;
export const POST = dispatch;
export const OPTIONS = dispatch;
