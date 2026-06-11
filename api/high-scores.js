const { neon } = require("@neondatabase/serverless");

const TABLE_NAME = "crystal_surfboard_high_scores";

function hasDatabase() {
  return Boolean(process.env.DATABASE_URL);
}

function cleanInitials(value) {
  return String(value || "AAA")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 3) || "AAA";
}

function normalizeScore(entry) {
  const score = Number(entry?.score);
  return {
    id: String(entry?.id || ""),
    initials: cleanInitials(entry?.initials),
    score: Number.isFinite(score) ? Math.max(0, Math.round(score)) : 0,
    result: String(entry?.result || "Route Run").slice(0, 80),
    date: entry?.date ? String(entry.date) : entry?.created_at ? String(entry.created_at) : new Date().toISOString()
  };
}

async function ensureTable(sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS ${sql(TABLE_NAME)} (
      id TEXT PRIMARY KEY,
      initials TEXT NOT NULL,
      score INTEGER NOT NULL,
      result TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL
    )
  `;
}

module.exports = async function handler(req, res) {
  res.setHeader("Content-Type", "application/json");

  if (!hasDatabase()) {
    res.status(200).json({ scores: [] });
    return;
  }

  const sql = neon(process.env.DATABASE_URL);
  await ensureTable(sql);

  if (req.method === "GET") {
    const rows = await sql`
      SELECT id, initials, score, result, created_at
      FROM ${sql(TABLE_NAME)}
      ORDER BY score DESC, created_at ASC
      LIMIT 8
    `;

    res.status(200).json({ scores: rows.map(normalizeScore) });
    return;
  }

  if (req.method === "POST") {
    const body = req.body || {};
    const scores = Array.isArray(body.scores) ? body.scores.map(normalizeScore) : [];

    await sql`DELETE FROM ${sql(TABLE_NAME)}`;
    for (const entry of scores.slice(0, 8)) {
      await sql`
        INSERT INTO ${sql(TABLE_NAME)} (id, initials, score, result, created_at)
        VALUES (${entry.id}, ${entry.initials}, ${entry.score}, ${entry.result}, ${entry.date})
      `;
    }

    res.status(200).json({ scores: scores.slice(0, 8) });
    return;
  }

  res.status(405).json({ message: "Method not allowed" });
};
