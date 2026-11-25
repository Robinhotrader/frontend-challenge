import { ArrowUpRight, Sparkles } from "lucide-react"

function HeroBanner() {
  return (
    <section className="hero-banner" id="inicio" aria-labelledby="hero-title">
      <div className="hero-banner__copy">
        <p className="hero-eyebrow">
          <Sparkles size={14} aria-hidden="true" />
          Marketplace de arte digital
        </p>
        <h1 id="hero-title">
          Seja dono do futuro <span>da arte digital</span>
        </h1>
        <p className="hero-description">
          Explore colecionáveis digitais exclusivos e encontre peças que combinam com o seu olhar.
        </p>
        <a className="hero-cta" href="#mercado">
          Explorar
          <ArrowUpRight size={17} strokeWidth={2} aria-hidden="true" />
        </a>
      </div>

      <div
        className="hero-art"
        role="img"
        aria-label="Ilustração de um macaco com jaqueta verde e óculos escuros."
      >
        <div className="hero-art__canvas" aria-hidden="true">
          <span className="hero-art__halo" />
          <picture className="hero-art__picture">
            <source media="(max-width: 700px)" srcSet="/kurio-ape-mobile.webp" type="image/webp" />
            <img
              className="hero-art__ape"
              src="/kurio-ape.webp"
              alt=""
              width={1278}
              height={1230}
              loading="eager"
              fetchPriority="high"
              decoding="async"
            />
          </picture>
          <span className="hero-art__spark hero-art__spark--top" />
          <span className="hero-art__spark hero-art__spark--side" />
        </div>
      </div>
    </section>
  )
}

export default HeroBanner
