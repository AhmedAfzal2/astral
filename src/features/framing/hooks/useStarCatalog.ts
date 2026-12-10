import { useEffect, useState } from "react";
import { getCachedCatalog, loadStarCatalog } from "../starReader";
import { StarCatalog } from "../types";

export default function useStarCatalog() {
  const [catalog, setCatalog] = useState<StarCatalog | null>(() =>
    getCachedCatalog(),
  );

  // for an edge case where the user opens directly into the framing screen
  useEffect(() => {
    if (!catalog) {
      loadStarCatalog().then(setCatalog);
    }
  }, [catalog]);

  return catalog;
}
