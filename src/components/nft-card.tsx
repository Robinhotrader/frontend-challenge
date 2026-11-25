import { Link } from "@tanstack/react-router"
import { Heart } from "lucide-react"
import type { Nft } from "@/lib/types"

interface NftCardProps {
  nft: Nft
  favorite?: boolean
  onToggleFavorite?: (id: string) => void
}

function NftCard({ nft, favorite = false, onToggleFavorite }: NftCardProps) {
  return (
    <article className="nft-card">
      {onToggleFavorite && (
        <button
          className={`nft-card__favorite${favorite ? " is-favorite" : ""}`}
          type="button"
          aria-label={favorite ? `Remover ${nft.name} dos favoritos` : `Adicionar ${nft.name} aos favoritos`}
          aria-pressed={favorite}
          onClick={() => onToggleFavorite(nft.id)}
        >
          <Heart size={17} fill={favorite ? "currentColor" : "none"} aria-hidden="true" />
        </button>
      )}
      <Link className="nft-card__art" to="/nft/$nftId" params={{ nftId: nft.id }} aria-label={`Ver ${nft.name}`}>
        <span className="nft-card__art-glow" aria-hidden="true" />
        <img src={nft.image} alt={nft.description} width={768} height={768} loading="lazy" decoding="async" />
        {nft.available === 0 && <span className="nft-card__sold">Esgotado</span>}
      </Link>
      <div className="nft-card__body">
        <div className="nft-card__title-row">
          <Link className="nft-card__name" to="/nft/$nftId" params={{ nftId: nft.id }}>{nft.name}</Link>
          <span className="nft-card__edition">{nft.edition} ed.</span>
        </div>
        <p className="nft-card__creator">por {nft.creator}</p>
        <div className="nft-card__bottom">
          <span className="nft-card__network">{nft.network}</span>
          <strong>{nft.priceEth} <small>ETH</small></strong>
        </div>
      </div>
    </article>
  )
}

export default NftCard
