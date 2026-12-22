// https://api-docs.deepseek.com/quick_start/pricing/
// Current Flash supports text and images. Legacy V3 aliases are migrated so
// an old Netlify DEEPSEEK_MODEL setting cannot keep Maria on a retired model.
export function deepseekModel(value) {
  const model = String(value || '').trim().replace(/^['"]|['"]$/g, '');
  return !model || ['deepseek-chat', 'deepseek-reasoner'].includes(model) ? 'deepseek-flash' : model;
}
