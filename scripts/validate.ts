import { formatProblem, validateFile } from './compile';

const paths = process.argv.slice(2);
if (!paths.length) {
  console.error('Usage: npm run validate content/<subject>/<deck>.json');
  process.exit(2);
}
let failed = false;
for (const path of paths) {
  const { errors, warnings } = validateFile(path);
  for (const w of warnings) console.warn(`warning: ${formatProblem(w)}`);
  for (const e of errors) console.error(`error: ${formatProblem(e)}`);
  if (errors.length) failed = true;
  else console.log(`OK: ${path}${warnings.length ? ` (${warnings.length} warning(s))` : ''}`);
}
process.exit(failed ? 1 : 0);
