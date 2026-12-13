
const SUPABASE_URL = "https://gohxzpekrunwgzakyyvp.supabase.co";
const SUPABASE_KEY = "sb_publishable_qeMkHdkFgn6QxJrzk-di3g_ik6wC14f";

function json(data, status = 200) {
  return Response.json(data, { status });
}

async function getUser(request) {
  const token = request.headers.get("Authorization");

  if (!token || !token.startsWith("Bearer ")) {
    return null;
  }

  const response = await fetch(
    SUPABASE_URL + "/auth/v1/user",
    {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: token
      }
    }
  );

  if (!response.ok) return null;

  const user = await response.json();
  return user.id ? user : null;
}

export async function onRequestGet({ request, env }) {
  const user = await getUser(request);

  const { results } = await env.DB.prepare(`
    SELECT groups.*,
      EXISTS (
        SELECT 1 FROM group_members
        WHERE group_id = groups.id
        AND user_id = ?
      ) AS joined
    FROM groups
    ORDER BY id DESC
  `).bind(user?.id || "").all();

  return json(results);
}

export async function onRequestPost({ request, env }) {
  const user = await getUser(request);

  if (!user) {
    return json({ error: "Bitte zuerst anmelden." }, 401);
  }

  const body = await request.json();
  const product = String(body.product || "").trim();
  const price = Number(body.price);
  const target = Number(body.target);

  if (!product || !Number.isFinite(price) ||
      price <= 0 || !Number.isInteger(target) ||
      target < 1) {
    return json({ error: "Ungültige Eingaben." }, 400);
  }

  const results = await env.DB.batch([
    env.DB.prepare(`
      INSERT INTO groups
      (product, price, participants, target, created_at)
      VALUES (?, ?, 1, ?, datetime('now'))
    `).bind(product, price, target),

    env.DB.prepare(`
      INSERT INTO group_members (group_id, user_id)
      VALUES (last_insert_rowid(), ?)
    `).bind(user.id)
  ]);

  return json({
    success: true,
    id: results[0].meta.last_row_id
  });
}

export async function onRequestPatch({ request, env }) {
  const user = await getUser(request);

  if (!user) {
    return json({ error: "Bitte zuerst anmelden." }, 401);
  }

  const { id } = await request.json();

  if (!Number.isSafeInteger(Number(id)) || Number(id) < 1) {
    return json({ error: "Ungültige Gruppe." }, 400);
  }

  const results = await env.DB.batch([
    env.DB.prepare(`
      INSERT INTO group_members (group_id, user_id)
      SELECT id, ? FROM groups
      WHERE id = ? AND participants < target
      ON CONFLICT(group_id, user_id) DO NOTHING
    `).bind(user.id, id),

    env.DB.prepare(`
      UPDATE groups
      SET participants = participants + 1
      WHERE id = ? AND changes() = 1
      RETURNING *
    `).bind(id)
  ]);

  if (!results[0].meta.changes) {
    return json({
      error: "Du bist bereits dabei oder die Gruppe ist voll."
    }, 409);
  }

  return json({
    success: true,
    group: results[1].results[0]
  });
}

export async function onRequestDelete({ request, env }) {
  const user = await getUser(request);

  if (!user) {
    return json({
      error: "Bitte zuerst anmelden."
    }, 401);
  }

  const { id } = await request.json();

  if (!Number.isSafeInteger(Number(id)) || Number(id) < 1) {
    return json({
      error: "Ungültige Gruppe."
    }, 400);
  }

  const results = await env.DB.batch([
    env.DB.prepare(`
      DELETE FROM group_members
      WHERE group_id = ? AND user_id = ?
    `).bind(id, user.id),

    env.DB.prepare(`
      UPDATE groups
      SET participants = MAX(0, participants - 1)
      WHERE id = ? AND changes() = 1
      RETURNING *
    `).bind(id)
  ]);

  if (!results[0].meta.changes) {
    return json({
      error: "Du bist nicht in dieser Kaufgruppe."
    }, 409);
  }

  return json({
    success: true,
    group: results[1].results[0]
  });
}
