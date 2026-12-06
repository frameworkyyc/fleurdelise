/**
 * Per-service page content. Optional fields (modes, duration, price, format) render NOTHING until supplied —
 * visitors never see placeholders. Copy here is drafted from Brand Kit v5 language and awaits Lise's approval
 * (tracked in docs/CONTENT-TRACKER.md). No outcome claims.
 */
import { training, type IconName } from './site';
import { SESSION_FACTS, AVAILABILITY, priceLabel, depositLabel, CANCELLATION_HOURS } from '../lib/session-facts';

export interface ServiceContent {
  slug: 'reiki' | 'eft' | 'tarot' | 'sit';
  name: string;
  icon: IconName;
  eyebrow: string;
  title: string;
  lead: string;
  metaTitle: string;
  metaDescription: string;
  overviewTitle: string;
  overview: string[];
  expect?: { title: string; text: string }[];
  how?: { title: string; intro?: string; steps: { title: string; text: string }[] };
  /** Supply when confirmed — rendered in "Session details". */
  details?: { format?: string; duration?: string; price?: string; deposit?: string; availability?: string };
  /** One short, service-specific "what to expect" line for the /services cards (the detail pages carry the full `expect` cards). */
  summary?: string;
  /** Virtual EFT / tarot only: show the link to the virtual-session preparation guide. */
  virtualGuide?: boolean;
  /** Lise's relevant training for this service — from `training` in site.ts (supplied by Lise; nothing inferred). */
  credentials?: { items: { label: string; detail: string; upcoming?: boolean; note?: string }[]; courses?: { heading: string; items: string[] } };
  upcoming?: boolean;
}

/** Session-details block for the three services — every figure comes from src/lib/session-facts.ts so it matches /book, /services and the emails. */
const detailsFor = (slug: 'reiki' | 'eft' | 'tarot') => ({
  format: SESSION_FACTS[slug].formatLabel,
  duration: SESSION_FACTS[slug].duration,
  price: priceLabel(slug),
  deposit: `${depositLabel(slug)} — Lise sends a secure link once you've agreed a time; non-refundable if you cancel less than ${CANCELLATION_HOURS} hours before your appointment`,
  availability: `${AVAILABILITY.replace(' only', '')} — Lise confirms a time with you`,
});

export const serviceContent: Record<ServiceContent['slug'], ServiceContent> = {
  reiki: {
    slug: 'reiki', name: 'Reiki', icon: 'reiki',
    eyebrow: 'Reiki', title: 'Reiki, gently',
    lead: 'A gentle practice many people find calming — offered alongside care from your doctor.',
    metaTitle: 'Reiki in Windsor, Ontario | Fleur de Lise Healing',
    metaDescription: 'In-person Reiki in Windsor, Ontario with Lise Pinard-Wolf, a Certified Master Usui Reiki Practitioner — $75 CAD, 60 minutes. Gentle complementary support.',
    overviewTitle: 'What is Reiki?',
    summary: 'Rest fully clothed on a massage table in dim light, with gentle aromatherapy and soothing sound. Light touch is optional.',
    overview: [
      'Reiki is a quiet, unhurried practice centred on rest and relaxation. Sessions are gentle, and you stay in charge of the pace.',
      'Sessions are with Lise Pinard-Wolf, a Certified Master Usui Reiki Practitioner. Reiki is offered in person in Windsor, Ontario — it is not available virtually.',
      'It is offered as complementary support — never as a replacement for medical or mental-health care.',
    ],
    expect: [
      { title: 'A short conversation first', text: 'Lise begins by talking with you about how you’re feeling and what you’d like from your time together. You decide how much to share.' },
      { title: 'Rest, fully clothed', text: 'You rest fully clothed on a massage table in dim lighting, with gentle aromatherapy and soothing sound.' },
      { title: 'Touch is optional', text: 'Reiki can include light touch or be completely hands-off. Tell Lise what you prefer — you can change your mind at any time.' },
    ],
    details: detailsFor('reiki'),
    credentials: { items: [{ label: 'Certified Master Usui Reiki Practitioner', detail: 'December 10, 2023' }] },
  },
  eft: {
    slug: 'eft', name: 'Emotional Freedom Technique', icon: 'eft',
    eyebrow: 'EFT · Tapping', title: 'Emotional Freedom Technique',
    lead: 'Gentle tapping, explained in plain words, with space to go at your own pace.',
    metaTitle: 'EFT Tapping in Windsor, Ontario | Fleur de Lise Healing',
    metaDescription: 'Emotional Freedom Technique (EFT) tapping with Lise Pinard-Wolf in Windsor, Ontario — in person or virtual, $65 CAD, 60 minutes. Gentle complementary support.',
    overviewTitle: 'What is EFT?',
    overview: [
      'Emotional Freedom Technique (EFT) — often called tapping — is a gentle self-care practice. It pairs light fingertip tapping on a series of points on the face and upper body with bringing a thought or feeling to mind.',
      'Lise completed Emotional Freedom Technique training in December 2025.',
      'It is offered as complementary support alongside, not instead of, medical or mental-health care.',
    ],
    how: {
      title: 'How tapping works',
      intro: 'Each step is explained in plain words, so you always know what’s happening.',
      steps: [
        { title: 'Notice', text: 'Choose what you’d like to focus on. You decide how much to share.' },
        { title: 'Tap', text: 'Gently tap with your fingertips on each point in turn.' },
        { title: 'Pause', text: 'Take a breath and notice how you feel, at your own pace.' },
      ],
    },
    summary: 'A short conversation about what you’d like to focus on, then guided tapping and clearing statements, with optional grounding to close.',
    virtualGuide: true,
    expect: [
      { title: 'Talk it through', text: 'A short conversation about what you’d like to focus on. You decide how much to share.' },
      { title: 'Guided tapping', text: 'Lise guides you through gentle tapping on a series of points, with clearing statements you say along with her.' },
      { title: 'Optional grounding to close', text: 'Your session can finish with a grounding exercise, so you can take a calm moment before you carry on with your day.' },
    ],
    details: detailsFor('eft'),
    credentials: { items: [{ label: 'Emotional Freedom Technique', detail: 'December 27, 2025' }] },
  },
  tarot: {
    slug: 'tarot', name: 'Tarot Readings', icon: 'tarot',
    eyebrow: 'Tarot', title: 'Tarot readings',
    lead: 'Card readings for reflection and perspective, in a calm and unhurried setting.',
    metaTitle: 'Tarot Readings in Windsor, Ontario | Fleur de Lise Healing',
    metaDescription: 'Tarot for the Soul in Windsor, Ontario with Lise Pinard-Wolf, practicing tarot since 2003 — in person or virtual, $70 CAD. Reflective, intuitive readings.',
    overviewTitle: 'What is a tarot reading?',
    overview: [
      'Tarot for the Soul is Lise’s intuitive, reflective approach to tarot — a way to look at a decision, a transition, or a time when you feel stuck. The cards become a starting point for reflection, perspective and conversation.',
      'Lise has been practicing tarot since 2003, and has continued to study the cards through further tarot courses.',
      'Readings are for reflection — not predictions or guarantees, and not a substitute for professional advice.',
    ],
    summary: 'Tarot for the Soul: an intuitive, reflective reading. The full hour is reserved for the cards, your questions and conversation.',
    virtualGuide: true,
    expect: [
      { title: 'Bring a question or a theme', text: 'Many people come with a decision, a transition, or a feeling of being stuck. You’re also welcome to arrive with no question at all.' },
      { title: 'Intuitive and reflective', text: 'Lise reads intuitively and may draw from more than one deck in a reading. The cards are a starting point for reflection, not predictions or guarantees.' },
      { title: 'The full hour is yours', text: 'Readings typically run 40–60 minutes. The whole hour is reserved for the reading, your questions and conversation, even if the cards finish sooner.' },
    ],
    details: detailsFor('tarot'),
    credentials: { items: [{ label: 'Practicing tarot', detail: 'Since 2003' }], courses: { heading: 'Tarot courses completed', items: training.tarotCourses } },
  },
  sit: {
    slug: 'sit', name: 'Subconscious Imprinting Technique', icon: 'sit', upcoming: true,
    eyebrow: 'Coming May 1, 2027', title: 'Subconscious Imprinting Technique (SIT)',
    lead: 'SIT joins the services at Fleur de Lise Healing on May 1, 2027.',
    metaTitle: 'Subconscious Imprinting Technique — Coming May 2027',
    metaDescription: 'Subconscious Imprinting Technique (SIT) launches at Fleur de Lise Healing in Windsor, Ontario on May 1, 2027. Ask to be notified when sessions open.',
    overviewTitle: 'What to know',
    overview: [
      'I’ll share more about SIT here as the launch gets closer.',
      'Certification expected April 2027, ahead of the May 1, 2027 launch.',
      'If you’d like to be among the first to hear when sessions open, send a note and I’ll be in touch.',
    ],
    credentials: { items: [{ label: 'Subconscious Imprinting Technique (SIT)', detail: 'Upcoming', upcoming: true, note: 'Certification expected April 2027' }] },
  },
};
