const fs = require('fs');

const env = fs.readFileSync('.env', 'utf8');
const getEnv = (k) => {
  const m = env.match(new RegExp('^' + k + '=(.*)$', 'm'));
  return m ? m[1].trim().replace(/^["']|["']$/g, '') : '';
};

const SUPABASE_URL = getEnv('VITE_SUPABASE_URL');
const SUPABASE_KEY = getEnv('SUPABASE_SERVICE_ROLE_KEY') || getEnv('VITE_SUPABASE_ANON_KEY');

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('❌ Faltan credenciales de Supabase en .env');
  process.exit(1);
}

const CARE_CERAMIC =
  'Limpiar con paño de microfibra suave, agua tibia y jabón neutro. Evitar esponjas metálicas, polvos abrasivos, cloro concentrado o ácidos fuertes para preservar el esmalte y el acabado metálico/mate.';
const CARE_STONE =
  'Limpiar regularmente con paño húmedo y jabón pH neutro. Secar después del uso para evitar acumulación de cal. No aplicar ácidos, vinagre ni limpiadores abrasivos; se recomienda sellador para piedra natural periódicamente.';
const SHIPPING_INFO =
  'Envío asegurado a todo el país con embalaje reforzado contra roturas de transporte. Garantía directa de 6 meses por defectos de fabricación.';

// Mapeo detallado para los 18 lavamanos de catálogo especial (Art Basin / Resin / Privados antiguos)
const SPECIAL_DETAILS = {
  'A524B-CBKUG04-M': {
    material: 'Cerámica Artística Vitrificada — Negro Mate con Bajo Esmalte',
    finish: 'Negro Mate con Bajo Esmalte',
    color: { name: 'Negro Mate', hex: '#1C1C1C' },
    dimensions: '360 x 360 x 125 mm',
  },
  'A544-GGCBK18': {
    material: 'Cerámica Artística Vitrificada — Exterior Dorado, Interior Negro Brillante con Aplique Dorado K18',
    finish: 'Dorado Exterior / Negro Brillante Interior',
    color: { name: 'Dorado y Negro', hex: '#C9A227' },
    dimensions: '420 x 420 x 125 mm',
  },
  'A585A-P01M': {
    material: 'Cerámica Artística Vitrificada — Mármol Mate P01M',
    finish: 'Mármol Mate P01M',
    color: { name: 'Mármol Mate', hex: '#D6D3CD' },
    dimensions: '600 x 380 x 130 mm',
  },
  'A691-CBKUG04-M': {
    material: 'Cerámica Artística Vitrificada — Negro Mate con Bajo Esmalte',
    finish: 'Negro Mate con Bajo Esmalte',
    color: { name: 'Negro Mate', hex: '#1C1C1C' },
    dimensions: '500 x 360 x 140 mm',
  },
  'A706-CUG04-M': {
    material: 'Cerámica Artística Vitrificada — Blanco Mate con Bajo Esmalte',
    finish: 'Blanco Mate con Bajo Esmalte',
    color: { name: 'Blanco Mate', hex: '#F3F2EE' },
    dimensions: '500 x 370 x 135 mm',
  },
  'A707-CUG20-M': {
    material: 'Cerámica Artística Vitrificada — Blanco Mate con Bajo Esmalte',
    finish: 'Blanco Mate con Bajo Esmalte',
    color: { name: 'Blanco Mate', hex: '#F3F2EE' },
    dimensions: '370 x 370 x 135 mm',
  },
  'A709-CUG01-M': {
    material: 'Cerámica Artística Vitrificada — Blanco Mate con Bajo Esmalte',
    finish: 'Blanco Mate con Bajo Esmalte',
    color: { name: 'Blanco Mate', hex: '#F3F2EE' },
    dimensions: '500 x 370 x 135 mm',
  },
  'A712-CA52M': {
    material: 'Cerámica Artística Vitrificada — Exterior Blanco Mate Texturizado y Café, Interior Café Mate',
    finish: 'Blanco Texturizado / Café Mate',
    color: { name: 'Café Mate', hex: '#6F4E37' },
    dimensions: '375 x 375 x 135 mm',
  },
  'A723-P04M': {
    name: 'Lavamanos A723-P04M',
    material: 'Cerámica Artística Vitrificada — Mármol Mate P04M',
    finish: 'Mármol Mate P04M',
    color: { name: 'Mármol Mate', hex: '#D6D3CD' },
    dimensions: 'Estándar Sobreponer',
  },
  'A725-CA42': {
    material: 'Cerámica Artística Vitrificada — Exterior Negro Brillante con Detalle Dorado, Interior Dorado',
    finish: 'Negro Brillante y Dorado',
    color: { name: 'Negro y Dorado', hex: '#B8972E' },
    dimensions: '370 x 370 x 130 mm',
  },
  'A734-CLKA-M1840': {
    name: 'Lavamanos A734-CLKA-M 1840',
    material: 'Cerámica Artística Vitrificada — Acabado Mate Contemporáneo',
    finish: 'Acabado Mate Contemporáneo',
    color: { name: 'Gris Piedra Mate', hex: '#8C8881' },
    dimensions: 'Estándar Sobreponer',
  },
  'A739-P429M': {
    material: 'Cerámica Artística Vitrificada — Mármol Mate P429M',
    finish: 'Mármol Mate P429M',
    color: { name: 'Mármol Mate', hex: '#C8C3BA' },
    dimensions: '500 x 340 x 145 mm',
  },
  'A787-CDGR-M': {
    material: 'Cerámica Artística Vitrificada — Gris Oscuro Mate',
    finish: 'Gris Oscuro Mate',
    color: { name: 'Gris Oscuro Mate', hex: '#4A4D50' },
    dimensions: '380 x 380 x 145 mm',
  },
  'A787-CMC-M': {
    material: 'Cerámica Artística Vitrificada — Café con Leche Mate',
    finish: 'Café con Leche Mate',
    color: { name: 'Café con Leche Mate', hex: '#A68B75' },
    dimensions: '380 x 380 x 145 mm',
  },
  'A787-GGCBK09': {
    material: 'Cerámica Artística Vitrificada — Exterior Dorado, Interior Negro Brillante con Aplique Dorado K09',
    finish: 'Dorado Exterior / Negro Brillante Interior',
    color: { name: 'Dorado y Negro', hex: '#C9A227' },
    dimensions: '380 x 380 x 145 mm',
  },
  'A787-P45M': {
    material: 'Cerámica Artística Vitrificada — Mármol Mate P45M',
    finish: 'Mármol Mate P45M',
    color: { name: 'Mármol Mate', hex: '#CFCAC2' },
    dimensions: '380 x 380 x 145 mm',
  },
  'A822-P04M': {
    material: 'Cerámica Artística Vitrificada — Mármol Mate P04',
    finish: 'Mármol Mate P04',
    color: { name: 'Mármol Mate', hex: '#D6D3CD' },
    dimensions: '380 x 380 x 130 mm',
  },
  'RB033': {
    material: 'Resina Arquitectónica — Mármol Mate',
    finish: 'Mármol Mate en Resina',
    color: { name: 'Mármol Mate', hex: '#D9D6D0' },
    dimensions: '395 x 395 x 140 mm',
  },
};

function inferBatchColor(sku, name, desc) {
  const upperSku = (sku || '').toUpperCase();
  if (upperSku.includes('GOLD')) return { name: 'Dorado Cepillado', hex: '#D4AF37' };
  if (upperSku.includes('ROSE')) return { name: 'Oro Rosa / Cobre', hex: '#B76E79' };
  if (upperSku.includes('BLACK')) return { name: 'Negro Mate', hex: '#1C1C1C' };

  // Para lavamanos en piedra, extraer el acabado desde la descripción si existe
  const m = (desc || '').match(/Acabado\s+([^.]+)\./i);
  const finishName = m ? m[1].trim() : 'Piedra Natural';
  const lower = finishName.toLowerCase();
  let hex = '#78716C';
  if (lower.includes('blanco') || lower.includes('blanca')) hex = '#E7E5E4';
  else if (lower.includes('crema') || lower.includes('travertino') || lower.includes('arenisca') || lower.includes('caliza')) hex = '#D6C7B2';
  else if (lower.includes('negro') || lower.includes('ébano') || lower.includes('antracita') || lower.includes('grafito') || lower.includes('basalto')) hex = '#3B3A39';
  return { name: finishName, hex };
}

async function main() {
  console.log('🔍 Consultando todos los productos en Supabase...');
  const res = await fetch(`${SUPABASE_URL}/rest/v1/products?select=*&order=name.asc`, {
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
    },
  });

  if (!res.ok) {
    console.error('❌ Error leyendo productos:', res.status, await res.text());
    process.exit(1);
  }

  const allProducts = await res.json();
  const lavamanos = allProducts.filter(
    (p) =>
      p.category === 'Lavamanos' ||
      /lavaman/i.test(p.name || '') ||
      /lavaman/i.test(p.slug || '')
  );

  console.log(`🛁 Encontrados ${lavamanos.length} lavamanos para organizar.`);

  let updatedCount = 0;
  let errorCount = 0;

  for (const p of lavamanos) {
    const sku = (p.sku || '').trim();
    const isStone = /piedra/i.test(p.name || '') || /piedra/i.test(p.materials || '');
    const special = SPECIAL_DETAILS[sku];

    let newName = p.name.trim();
    if (special && special.name) {
      newName = special.name;
    } else if (newName === 'Lavamanos en Piedra 010-60--03') {
      newName = 'Lavamanos en Piedra 010-60-03';
    }

    let newDescription = p.description || '';
    let newMaterials = p.materials;
    let newDimensions = p.dimensions;
    let newColors = Array.isArray(p.colors) && p.colors.length > 0 ? p.colors : [];

    if (special) {
      newMaterials = special.material;
      newDimensions = special.dimensions;
      newColors = [special.color];
      const dimText =
        special.dimensions && special.dimensions !== 'Estándar Sobreponer'
          ? ` Medidas: ${special.dimensions}.`
          : '';
      newDescription = `${newName} (Ref. SKU: ${sku}). Acabado ${special.finish}.${dimText} Lavamanos de sobreponer de diseño arquitectónico con alta durabilidad y fácil mantenimiento. Garantía de 6 meses por defectos de fabricación.`;
    } else {
      // Series 400/4080/4085/4736 y Lavamanos en Piedra
      if (newColors.length === 0) {
        newColors = [inferBatchColor(sku, newName, newDescription)];
      }
      // Limpiar cualquier mención antigua de garantía distinta y añadir garantía de 6 meses
      newDescription = newDescription
        .replace(/Lavamanos en Piedra 010-60--03/g, 'Lavamanos en Piedra 010-60-03')
        .replace(/\s*Garant[ií]a[^.]*\.?/gi, '')
        .trim();
      if (newDescription && !newDescription.endsWith('.')) {
        newDescription += '.';
      }
      newDescription = `${newDescription} Garantía de 6 meses por defectos de fabricación.`.trim();
    }

    // Limpiar original_price inválido (menor o igual a price)
    const newOriginalPrice =
      p.original_price && Number(p.original_price) > Number(p.price)
        ? p.original_price
        : null;

    const payload = {
      name: newName,
      category: 'Lavamanos',
      brand_collection: 'Diseño Tu Espacio Bath Collection',
      style: isStone ? 'Orgánico Moderno' : 'Contemporáneo',
      warranty: '6 meses',
      original_price: newOriginalPrice,
      materials: newMaterials,
      dimensions: newDimensions,
      colors: newColors,
      description: newDescription,
      care_instructions: isStone ? CARE_STONE : CARE_CERAMIC,
      shipping_returns_info: SHIPPING_INFO,
      updated_by: 'system_catalog_organizer',
    };

    const patchRes = await fetch(`${SUPABASE_URL}/rest/v1/products?id=eq.${p.id}`, {
      method: 'PATCH',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify(payload),
    });

    if (!patchRes.ok) {
      errorCount++;
      console.error(`❌ Error actualizando ${p.name} (${p.id}):`, patchRes.status, await patchRes.text());
    } else {
      updatedCount++;
    }
  }

  console.log(`\n✅ Actualización en Supabase finalizada: ${updatedCount} exitosos, ${errorCount} errores.`);

  // Sincronizar fallback local src/data/realInventory.json
  const inventoryPath = 'src/data/realInventory.json';
  if (fs.existsSync(inventoryPath)) {
    const freshRes = await fetch(`${SUPABASE_URL}/rest/v1/products?category=eq.Lavamanos&select=*&order=name.asc`, {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
      },
    });
    const freshLavamanos = await freshRes.json();
    const localInventory = JSON.parse(fs.readFileSync(inventoryPath, 'utf8'));

    let localUpdated = 0;
    const byId = new Map(freshLavamanos.map((item) => [item.id, item]));
    const bySku = new Map(freshLavamanos.map((item) => [(item.sku || '').trim(), item]));

    const nextInventory = localInventory.map((item) => {
      const match = byId.get(item.id) || (item.sku ? bySku.get(item.sku.trim()) : null);
      if (match) {
        localUpdated++;
        return {
          ...item,
          name: match.name,
          category: match.category,
          brand_collection: match.brand_collection,
          style: match.style,
          warranty: match.warranty,
          original_price: match.original_price,
          materials: match.materials,
          dimensions: match.dimensions,
          colors: match.colors,
          description: match.description,
          care_instructions: match.care_instructions,
          shipping_returns_info: match.shipping_returns_info,
        };
      }
      return item;
    });

    fs.writeFileSync(inventoryPath, JSON.stringify(nextInventory, null, 2));
    console.log(`💾 Sincronizados ${localUpdated} lavamanos en ${inventoryPath}.`);
  }
}

main().catch((err) => {
  console.error('❌ Error inesperado:', err);
  process.exit(1);
});
