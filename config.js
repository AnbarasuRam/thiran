// Where the app sends orders and sign-ups. See docs/backend.md.
// Leave both empty and the app works as before: everything stays on the parent's phone.
//
// url: your Supabase Project URL, e.g. https://abcdefghijklmnop.supabase.co
// key: your Supabase "publishable" (or legacy "anon public") key. It is meant to be public:
//      the rules in supabase/schema.sql decide what it can do. Never put the secret or
//      service_role key here.
window.LBM_DB = {
  url: '',
  key: ''
};

// The farm's contact sheet on the home page ("Make it at the farm"). These are shown to every
// visitor, so fill in only what you're happy to publish. Empty fields show as "to be added".
// phone and whatsapp: 10-digit Indian mobile numbers. map: a Google Maps share link.
// whatsapp also turns on "Order on WhatsApp" on every kit page; empty, people order with a short form.
// team: the people a family will meet, e.g. [{name: 'Anbu', role: 'Woodwork, founder'}]
window.LBM_FARM = {
  place: 'Our farm near Annur, Coimbatore, Tamil Nadu',
  address: '',
  map: '',
  phone: '',
  whatsapp: '',
  email: '',
  hours: '',
  team: []
};

// Optional videos for the Build tab's steps: a link (e.g. YouTube) per step adds a "Watch the video"
// button under that step's animation. Steps: legs, rails, planks, m1, m2, m3, fin.
window.LBM_VIDEOS = {};

// Where the design guide runs (the server/ folder: LangGraph + Claude + the 3D engine). Leave empty to use
// the app's own talk mode (or Claude directly on claude.ai). See docs/chat.md.
// e.g. https://thiran-advisor.onrender.com
window.LBM_ADVISOR = {
  url: ''
};
