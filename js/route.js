// "Where does your problem plug in?": a transparent keyword model over Elevate's five transformation solutions.
// The answer lights that solution's landing ring on the water and pre-fills an email with the visitor's words.
export const SERVICES = [
  {
    name: 'PROCESS AUTOMATION',
    why: 'Automate repetitive tasks, streamline workflows, and increase operational efficiency.',
    words: [
      'copy',
      'paste',
      'manual',
      'repetit',
      'spreadsheet',
      'duplicate',
      'tagging',
      'tag ',
      'all day',
      'automat',
      'workflow',
      'efficien',
      'by hand',
      'hand-off',
      'handoff',
      'repeat',
      'rekey',
      're-key',
    ],
  },
  {
    name: 'AI & DATA INTELLIGENCE',
    why: 'Leverage AI, machine learning and data analytics to uncover insights and drive smarter decisions.',
    words: [
      ' ai ',
      'ai tool',
      'machine learning',
      'data',
      'insight',
      'analytic',
      'predict',
      'report',
      'dashboard',
      'trust',
      'which',
      'decision',
      'forecast',
      'chatbot',
      'model',
    ],
  },
  {
    name: 'TECHNOLOGY & PLATFORM',
    why: 'Modernize systems, integrate platforms, and build a future-ready digital foundation.',
    words: [
      'system',
      'legacy',
      'integrat',
      'platform',
      'modern',
      'migrat',
      'cloud',
      'connect',
      'outdated',
      ' old ',
      'stack',
      'infrastructure',
      ' api',
      'software',
      'technology',
    ],
  },
  {
    name: 'ENTERPRISE OPERATIONS',
    why: 'Centralize procedures, workflows, documents, governance, AI knowledge, and role-based training in one platform.',
    words: [
      'governance',
      'compliance',
      'polic',
      'reorg',
      'restructur',
      'centraliz',
      'knowledge',
      'audit',
      'standardi',
      'inconsisten',
      'satisfaction',
      'csat',
      'nps',
      'scattered',
      'sprawl',
      'ownership',
      'accountab',
      'process',
      'procedure',
      'document',
      'escalat',
      'quality',
    ],
  },
  {
    name: 'TRAINING & DOCUMENTATION',
    why: 'Create the procedures, job aids, and role-based training people need to adopt and sustain the new way of working.',
    words: [
      'train',
      'teach',
      'coach',
      'lead',
      'manager',
      'onboard',
      'new hire',
      'skill',
      'struggl',
      'workshop',
      'learn',
      'agents to',
      'upskill',
      'confidence',
      'job aid',
      'documentation',
      'adopt',
      'sop',
      'course',
      '200',
      'everyone',
      'whole team',
    ],
  },
];

export function classify(text) {
  const t = ` ${text.toLowerCase()} `;
  const scores = SERVICES.map((s) => s.words.reduce((n, w) => n + (t.includes(w) ? 1 : 0), 0));
  const total = scores.reduce((a, b) => a + b, 0);
  const best = total === 0 ? 3 : scores.indexOf(Math.max(...scores));
  return { best, unsure: total === 0 };
}

export function initRoute({ onRoute, reduced }) {
  const input = document.querySelector('[data-route-input]');
  if (!input) return { current: () => 0 };
  const nameEl = document.querySelector('[data-route-name]');
  const whyEl = document.querySelector('[data-route-why]');
  const send = document.querySelector('[data-route-send]');
  const result = document.querySelector('[data-route-result]');
  const form = document.querySelector('[data-route-form]');
  const examples = [...document.querySelectorAll('[data-example]')];
  let current = 0;

  function route(text) {
    const { best, unsure } = classify(text);
    current = best;
    const s = SERVICES[best];
    nameEl.textContent = s.name;
    whyEl.textContent = unsure
      ? 'Not enough to go on yet. Enterprise Operations is where we start when a problem has many parts.'
      : s.why;
    const body = `Hi Elevate,\n\nOur support problem: ${text.trim() || '(not written yet)'}\n\nYour site pointed it to ${s.name}. Can we talk?\n`;
    send.href = `mailto:info@elevate-support.com?subject=${encodeURIComponent(`${s.name}: a support problem`)}&body=${encodeURIComponent(body)}`;
    onRoute(best);
  }

  let timer = 0;
  input.addEventListener('input', () => {
    examples.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    clearTimeout(timer);
    timer = setTimeout(() => route(input.value), 260);
  });
  examples.forEach((b) => {
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => {
      examples.forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      input.value = b.dataset.example;
      route(input.value);
    });
  });

  // an idle tour through the examples until the visitor touches the form
  let touring = !reduced,
    step = 0,
    tourTimer = 0;
  const stopTour = () => {
    touring = false;
    clearInterval(tourTimer);
    result.setAttribute('aria-live', 'polite');
  };
  ['pointerdown', 'keydown', 'focusin', 'click'].forEach((t) => form.addEventListener(t, stopTour, true));
  new IntersectionObserver(
    (entries) => {
      const on = entries[entries.length - 1].isIntersecting;
      clearInterval(tourTimer);
      if (on && touring) {
        tourTimer = setInterval(() => {
          if (!touring) return;
          const b = examples[step++ % examples.length];
          examples.forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
          route(b.dataset.example);
        }, 2800);
      }
    },
    { threshold: 0.4 },
  ).observe(form);

  route(examples[0].dataset.example);
  examples[0].setAttribute('aria-pressed', 'true');
  return { current: () => current };
}
