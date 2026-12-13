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
