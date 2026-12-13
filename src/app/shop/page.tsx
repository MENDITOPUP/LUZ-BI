
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function Shop() {
  const products = await query<any>(
    "SELECT id, name, description, category, price_htg, image_url FROM products WHERE active = true ORDER BY created_at DESC"
  );

  return (
    <main className="shell">
      <header className="top">
        <a className="brand" href="/">
          DARK<span>.</span>
        </a>

        <nav className="navlinks">
          <a href="/shop">Boutique</a>
          <a href="/wallet">Portefeuille</a>
          <a href="/orders">Commandes</a>
          <a className="loginlink" href="/login">
            Mon compte
          </a>
        </nav>
      </header>

      <section className="section">
        <span className="eyebrow">CATALOGUE DARK</span>
        <h1 className="account-title">La boutique.</h1>
        <p className="muted">
          Produits numériques et recharges, réunis au même endroit.
        </p>

        {products.length === 0 ? (
          <div className="panel empty">
            Aucun produit disponible pour le moment.
          </div>
        ) : (
          <div className="products">
            {products.map((p: any) => (
              <article className="product panel" key={p.id}>
                <div className="product-art">
                  {p.image_url ? (
                    <img src={p.image_url} alt={p.name} />
                  ) : (
                    <span>{String(p.category).toUpperCase()}</span>
                  )}
                </div>

                <small>{p.category}</small>
                <h3>{p.name}</h3>
                <p>{p.description}</p>

                <div className="buyrow">
                  <b>
                    {Number(p.price_htg).toLocaleString("fr-FR")} HTG
                  </b>

                  <a
                    className="loginlink"
                    href={`/?product=${encodeURIComponent(p.id)}`}
                  >
                    Acheter
                  </a>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <footer>
        <a className="brand" href="/">
          DARK<span>.</span>
        </a>
        <a href="/support">Assistance</a>
      </footer>
    </main>
  );
}
