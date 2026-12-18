import { gableMesh, turretMesh } from './crown.js';
import type { PartMesh, Props } from './mesh.js';
import { balustradeMesh, bracketMesh, columnMesh, corniceMesh, fenceMesh, friezeMesh, shinglesMesh } from './ornament.js';
import { chimneyMesh, deckMesh, doorMesh, panelMesh, porticoMesh, roofMesh, sidingMesh, stairsMesh, storefrontMesh, windowMesh } from './parts.js';

/** The part nodes by type, for a grammar to put at its final pieces. */
export const partMakers: Readonly<Record<string, (props: Props, node: string) => PartMesh>> = {
  'c3d::window': windowMesh, 'c3d::door': doorMesh, 'c3d::roof': roofMesh, 'c3d::siding': sidingMesh,
  'c3d::cornice': corniceMesh, 'c3d::wallPanel': panelMesh, 'c3d::stairs': stairsMesh, 'c3d::portico': porticoMesh, 'c3d::chimney': chimneyMesh,
  'c3d::bracket': bracketMesh, 'c3d::frieze': friezeMesh, 'c3d::balustrade': balustradeMesh, 'c3d::column': columnMesh,
  'c3d::shingles': shinglesMesh, 'c3d::pediment': gableMesh, 'c3d::turret': turretMesh, 'c3d::storefront': storefrontMesh, 'c3d::deck': deckMesh, 'c3d::fence': fenceMesh,
};
