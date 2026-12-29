// What a brief can hold and the stages a project moves through. Shared by the
// API and by bringing a project in from a ZIP, so both accept the same things.
import { z, text } from './validate.js';

export const STAGES = ['brief', 'research', 'concepts', 'refine', 'deliver'];

export const briefSchema = z.object({
  client: text(200).optional(),
  summary: text(2000).optional(),
  audience: text(2000).optional(),
  goals: text(2000).optional(),
  deliverables: text(2000).optional(),
  constraints: text(2000).optional(),
  tone: text(600).optional(),
  deadline: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2027-01-31'), z.literal('')]).optional(),
  keywords: z.array(text(40)).max(24).optional(),
});
