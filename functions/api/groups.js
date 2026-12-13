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

export async function onRequestPost(context) {
  try {
    const data = await context.request.json();

    const product = typeof data.product === "string"
      ? data.product.trim() : "";
    const price = Number(data.price);
    const target = Number(data.target ?? 100);

    if (!product || product.length > 200 ||
        !Number.isFinite(price) || price <= 0 ||
        !Number.isInteger(target) || target < 1) {
      return Response.json(
        { error: "Ungültige Produktdaten" },
        { status: 400 }
      );
    }

    const result = await context.env.DB
      .prepare(
        "INSERT INTO groups (product, price, participants, target, created_at) VALUES (?, ?, ?, ?, ?)"
      )
      .bind(product, price, 1, target, new Date().toISOString())
      .run();

    return Response.json(
      { success: true, id: result.meta.last_row_id },
      { status: 201 }
    );
  } catch (error) {
    return Response.json(
      { error: "Speichern fehlgeschlagen" },
      { status: 500 }
    );
  }
}
