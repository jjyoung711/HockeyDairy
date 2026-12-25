// Supabase Edge Function 입구. 하는 일은 calendar.mjs에 있다 (테스트: tests/unit/calendar.test.mjs).
import app from './calendar.mjs';

Deno.serve((request) => app.fetch(request));
