import { useEffect, useState } from "react";
import {
  getCachedCatalog,
  getCachedStarTiles,
  loadStarCatalog,
  loadStarTiles,
  StarCatalog,
  StarTiles,
} from "./starReader";

export default function useStarCatalog() {
  const [catalog, setCatalog] = useState<StarCatalog | null>(() =>
    getCachedCatalog(),
  );

  const [tiles, setTiles] = useState<StarTiles | null>(() =>
    getCachedStarTiles(),
  );

  // for an edge case where the user opens directly into the framing screen
  useEffect(() => {
    if (!catalog) loadStarCatalog().then(setCatalog);
    if (!tiles) loadStarTiles().then(setTiles);
  }, [catalog, tiles]);

  return { catalog, tiles };
}
