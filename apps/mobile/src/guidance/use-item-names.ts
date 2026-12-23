import { useEffect, useState } from 'react';

/**
 * Something on screen that has no name yet: an exact catalogue version, or a
 * shelf item the owner saved without a name.
 */
export interface NameRequest {
  readonly kind: 'product-version' | 'tool-version' | 'shelf-item';
  readonly id: string;
}

export const CATALOGUE_LINKED_PRODUCT = 'Catalogue-linked product';

// The readers are loaded when a name is first needed, so a screen with nothing
// to name never pulls the client in.
async function readName({ kind, id }: NameRequest): Promise<string | null> {
  if (kind === 'tool-version') {
    const { getToolCatalogueDetail } = await import('../tool-catalogue-api');
    return (await getToolCatalogueDetail({ versionId: id })).identity.toolName;
  }
  const { getCatalogueProductDetail } = await import('../catalogue-detail-api');
  if (kind === 'product-version') return (await getCatalogueProductDetail({ versionId: id })).identity.productName;
  const { getUserProduct } = await import('../shelf-api');
  const versionId = (await getUserProduct(id))?.versionId;
  if (!versionId) return null;
  try {
    return (await getCatalogueProductDetail({ versionId, userProductId: id })).identity.productName;
  } catch {
    return CATALOGUE_LINKED_PRODUCT;
  }
}

/**
 * Names by request id, filled in as the owner-scoped reads answer. A failed or
 * empty read adds nothing: the caller keeps its own wording for an unknown.
 */
export function useItemNames(requests: readonly NameRequest[]): ReadonlyMap<string, string> {
  const [names, setNames] = useState<ReadonlyMap<string, string>>(() => new Map());
  const key = JSON.stringify(requests);
  useEffect(() => {
    let cancelled = false;
    for (const request of JSON.parse(key) as NameRequest[]) {
      void readName(request).then(
        name => {
          if (!cancelled && name !== null) setNames(known => new Map(known).set(request.id, name));
        },
        () => undefined,
      );
    }
    return () => {
      cancelled = true;
    };
  }, [key]);
  return names;
}
