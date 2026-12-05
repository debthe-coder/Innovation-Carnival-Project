import { Database } from './database.js';
import { generateFullLibrary } from './data/libraryGenerator.js';

export function seedDatabase(): void {
  console.log('[Seed] Generating comprehensive problem library...');
  const problems = generateFullLibrary();
  console.log(`[Seed] Generated ${problems.length} unique problem definitions.`);
  let inserted = 0;
  for (const prob of problems) {
    Database.saveProblem(prob);
    inserted++;
  }
  console.log(`[Seed] Successfully seeded ${inserted} problems into database.`);
  console.log(`[Seed] Total problems in DB now: ${Database.getProblemCount()}`);
}

if (process.argv[1]?.endsWith('seed.ts') || process.argv[1]?.endsWith('seed.js')) {
  seedDatabase();
}
