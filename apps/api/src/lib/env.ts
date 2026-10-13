/** Required environment variable. The error names the variable, never its value. */
export function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`missing env ${name}`);
  return v;
}
