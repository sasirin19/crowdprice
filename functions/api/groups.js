export async function onRequestGet(context) {
  try {
    const { results } = await context.env.DB
      .prepare("SELECT * FROM groups ORDER BY id DESC")
      .all();

    return Response.json(results);
  } catch (error) {
    return Response.json(
      { error: "Datenbankfehler" },
      { status: 500 }
    );
  }
}
