// A stand-in language model for automated tests and offline demos. It
// returns a well-formed direction built only from what it was sent, so the
// whole pipeline (selection, prompt, parsing, validation, storage) can be
// exercised without a key or a network. It is refused in production by
// config.js, and anything it writes is labelled model "mock".
export const mockProvider = {
  name: 'mock',
  model: 'mock',
  lastRequest: null,
  async complete(request) {
    mockProvider.lastRequest = request;
    if (request.task === 'brand') return { text: JSON.stringify(mockBrand(request.prompt)), usage: null, model: 'mock' };
    if (request.task === 'edit') return { text: JSON.stringify(mockEdit(request.prompt)), usage: null, model: 'mock' };
    const ids = [...request.prompt.matchAll(/<reference id="(\d+)"/g)].map((m) => Number(m[1]));
    const colors = [...new Set([...request.prompt.matchAll(/#[0-9a-f]{6}/gi)].map((m) => m[0].toLowerCase()))];
    const half = Math.max(1, Math.ceil(ids.length / 2));
    const direction = {
      statement:
        'MOCK OUTPUT. A quiet, confident direction that lets a small set of strong references lead: restrained colour, deliberate type, generous space.',
      themes: [
        { name: 'Restraint first', description: 'Few elements, each given room. Mock theme built from the first half of the references.', evidence: ids.slice(0, half) },
        { name: 'One loud note', description: 'A single accent carries the energy. Mock theme built from the rest.', evidence: ids.slice(half).concat(99999999) },
      ],
      palette: { notes: 'Lead with the darkest and lightest shared colours; use the most saturated one sparingly.', colors: colors.slice(0, 4).concat('#123abc') },
      typography: 'One characterful display face against a plain text face.',
      imagery: 'Close crops, natural light, real texture.',
      tone_words: ['measured', 'warm', 'direct'],
      avoid: ['Stock gradients', 'More than one accent colour'],
      tensions: ['Some references are playful while the brief asks for calm.'],
      gaps: ['No references yet for motion or small-size use.'],
      next_steps: ['Pick the accent colour.', 'Sketch three layouts using only the first theme.'],
    };
    return { text: '```json\n' + JSON.stringify(direction, null, 2) + '\n```', usage: { input_tokens: 0, output_tokens: 0 }, model: 'mock' };
  },
};

function mockBrand(prompt) {
  const colors = [...new Set([...prompt.matchAll(/#[0-9a-f]{6}/gi)].map((m) => m[0].toLowerCase()))];
  return {
    tagline: 'MOCK OUTPUT tagline',
    story: 'MOCK OUTPUT. Where the brand comes from and what it is for, in the plainest words, using only what the brief says.',
    values: [
      { name: 'Unhurried', description: 'Mock value. Nothing is rushed, including the customer.' },
      { name: 'Plain', description: 'Mock value. Say what it is.' },
    ],
    voice: {
      summary: 'Mock voice. Short sentences and dry humour.',
      traits: [{ name: 'Short', description: 'Few words.' }],
      weSay: ['Open from six.'],
      weDontSay: ['Elevate your morning ritual'],
    },
    colors: [...colors.map((hex, i) => ({ hex, name: `Mock colour ${i + 1}`, meaning: 'Mock meaning.', usage: 'Mock usage.' })), { hex: '#123abc', name: 'Invented' }],
    imagery: { description: 'Mock imagery. Natural light, hands and objects.', avoid: 'Mock: filters.' },
    rules: [{ kind: 'do', text: 'Mock: leave the material showing.' }, { kind: 'dont', text: 'Mock: use two accents at once.' }],
  };
}

// Understands a handful of requests, enough to try the editor without a key.
function mockEdit(prompt) {
  const ask = (prompt.match(/<request>\n([\s\S]*?)\n<\/request>/)?.[1] || '').toLowerCase();
  const hex = ask.match(/#[0-9a-f]{6}/)?.[0];
  if (/logo|picture|photo/.test(ask)) return { reply: 'Mock: upload that to the board first, then pick it in the Logo part.', changes: {} };
  if (hex) return { reply: `Mock: the lead colour is now ${hex}.`, changes: { colors: [{ hex, name: 'Mock red', role: 'primary' }, { hex: '#f6efe1', name: 'Paper', role: 'neutral' }] } };
  if (/loud|quiet/.test(ask)) return { reply: 'Mock: changed the look of the pages.', changes: { style: /loud/.test(ask) ? 'loud' : 'quiet' } };
  return { reply: 'Mock: a warmer voice and a new line.', changes: { tagline: 'Come in, it’s warm', voice: { summary: 'Mock: warm, like someone who saved you a seat.' }, logos: [{ itemId: 1 }], style: 'nonsense' } };
}
