import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { closeDatabase, initDatabase } from '../src/config/database.js';
import { buildFineTuneDatasetJsonl, runAtsEvaluationHarness } from '../src/services/finetune.service.js';

dotenv.config();
initDatabase();

try {
  const evaluation = runAtsEvaluationHarness();
  const userId = Number(process.env.EXPORT_USER_ID || 0);
  const outDir = path.resolve(process.cwd(), 'data', 'finetune');
  fs.mkdirSync(outDir, { recursive: true });

  if (Number.isInteger(userId) && userId > 0) {
    const ds = buildFineTuneDatasetJsonl(userId);
    const outPath = path.join(outDir, `jobgrid-sft-user-${userId}.jsonl`);
    fs.writeFileSync(outPath, ds.jsonl, 'utf8');
    console.log(JSON.stringify({ exported: ds.count, piiScrubbed: ds.piiScrubbed, file: outPath, evaluation }, null, 2));
  } else {
    console.log(
      JSON.stringify(
        {
          exported: 0,
          hint: 'Set EXPORT_USER_ID=<id> to export PII-scrubbed SFT JSONL for a specific account.',
          evaluation,
        },
        null,
        2
      )
    );
  }
} finally {
  closeDatabase();
}
