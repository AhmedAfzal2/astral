import { useEffect, useState } from "react";
import { StarCatalog } from "../types";
import { getCachedCatalog, loadStarCatalog } from "./starReader";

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
