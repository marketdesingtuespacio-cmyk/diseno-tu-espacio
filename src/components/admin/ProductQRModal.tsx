import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import {
  X,
  Printer,
  Download,
  Copy,
  Check,
  QrCode,
  ExternalLink,
  PackageCheck,
} from 'lucide-react';
import { Product } from '../../types';

interface ProductQRModalProps {
  isOpen: boolean;
  onClose: () => void;
  product?: Product | null;
  products?: Product[];
}

export const ProductQRModal: React.FC<ProductQRModalProps> = ({
  isOpen,
  onClose,
  product,
  products = [],
}) => {
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const itemsToRender: Product[] = product
    ? [product]
    : products.length > 0
    ? products
    : [];

  useEffect(() => {
    if (!isOpen || itemsToRender.length === 0) return;

    let isMounted = true;
    const origin = window.location.origin;

    const generateAll = async () => {
      const newMap: Record<string, string> = {};
      for (const item of itemsToRender) {
        try {
          // Usar enlace corto /p/[sku] y nivel de corrección 'L' para generar un QR con pocos cuadros (bloques grandes y lectura ultra rápida en celulares)
          const shortIdentifier = (item.sku && item.sku.trim().length > 0) ? item.sku.trim() : (item.slug || item.id);
          const productUrl = `${origin}/p/${encodeURIComponent(shortIdentifier)}`;
          const dataUrl = await QRCode.toDataURL(productUrl, {
            width: 320,
            margin: 1, // Margen compacto para maximizar los cuadros (nítido al imprimir con image-rendering: pixelated)
            errorCorrectionLevel: 'L', // Nivel L (Low ~7%): Pocos cuadros, bloques grandes, ideal para escanear de lejos con cualquier cámara
            color: {
              dark: '#000000',
              light: '#ffffff',
            },
          });
          newMap[item.id] = dataUrl;
        } catch (err) {
          console.error('Error generando QR para producto:', item.id, err);
        }
      }
      if (isMounted) {
        setQrMap(newMap);
      }
    };

    generateAll();

    return () => {
      isMounted = false;
    };
  }, [isOpen, itemsToRender.length, product?.id]);

  // Bloquear scroll del fondo y cerrar con Escape mientras el modal está abierto
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || itemsToRender.length === 0) return null;

  const formatCOP = (val?: number) => {
    if (!val) return '$0 COP';
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      maximumFractionDigits: 0,
    }).format(val);
  };

  const escapeHtml = (str: string) =>
    str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const handlePrint = () => {
    const printableItems = itemsToRender.filter((item) => Boolean(qrMap[item.id]));
    if (printableItems.length === 0) return;

    const sheetsHtml = printableItems
      .map((item) => {
        const refLabel = escapeHtml((item.sku && item.sku.trim().length > 0 ? item.sku.trim() : item.id).toUpperCase());
        const qrSrc = qrMap[item.id];
        return `
          <div class="qr-sheet">
            <div class="qr-box">
              <img class="qr-img" src="${qrSrc}" alt="QR ${refLabel}" />
            </div>
            <div class="qr-divider"></div>
            <div class="qr-ref">REF: ${refLabel}</div>
            <div class="qr-brand">DISEÑO TU ESPACIO</div>
          </div>
        `;
      })
      .join('');

    const printHtml = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Etiqueta QR - Diseño Tu Espacio</title>
  <style>
    @page {
      margin: 8mm;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    html, body {
      width: 100%;
      background: #ffffff;
      color: #000000;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .qr-sheet {
      width: 100%;
      height: calc(100vh - 2mm);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      padding: 4mm;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .qr-sheet:not(:last-child) {
      page-break-after: always;
      break-after: page;
    }
    .qr-box {
      width: min(86vw, 72vh, 165mm);
      aspect-ratio: 1 / 1;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .qr-img {
      width: 100%;
      height: 100%;
      display: block;
      object-fit: contain;
      image-rendering: pixelated;
      image-rendering: crisp-edges;
    }
    .qr-divider {
      width: min(76vw, 140mm);
      height: 1.5pt;
      background: #000000;
      margin: 6mm 0 5mm 0;
    }
    .qr-ref {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: clamp(20pt, 5vw, 34pt);
      font-weight: 900;
      letter-spacing: 0.04em;
      color: #000000;
      line-height: 1.15;
      word-break: break-word;
    }
    .qr-brand {
      margin-top: 3mm;
      font-size: clamp(13pt, 3.2vw, 22pt);
      font-weight: 800;
      letter-spacing: 0.22em;
      text-transform: uppercase;
      color: #111111;
      line-height: 1.2;
    }
  </style>
</head>
<body>
  ${sheetsHtml}
</body>
</html>`;

    // Imprimir en un iframe aislado para que salga EXACTAMENTE 1 página por QR (sin las 43 páginas del dashboard)
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);

    const iframeDoc = iframe.contentWindow?.document;
    if (!iframeDoc || !iframe.contentWindow) {
      document.body.removeChild(iframe);
      return;
    }

    iframeDoc.open();
    iframeDoc.write(printHtml);
    iframeDoc.close();

    const triggerPrint = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        setTimeout(() => {
          if (iframe.parentNode) {
            iframe.parentNode.removeChild(iframe);
          }
        }, 1500);
      }
    };

    const imgs = Array.from(iframeDoc.images);
    if (imgs.every((img) => img.complete)) {
      setTimeout(triggerPrint, 80);
    } else {
      let loaded = 0;
      const onDone = () => {
        loaded += 1;
        if (loaded >= imgs.length) {
          setTimeout(triggerPrint, 80);
        }
      };
      imgs.forEach((img) => {
        img.onload = onDone;
        img.onerror = onDone;
      });
    }
  };

  const handleDownloadQR = (prod: Product) => {
    const rawQr = qrMap[prod.id];
    if (!rawQr) return;

    // Generar imagen PNG sticker completa con QR + Referencia + Nombre de la empresa debajo
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Fondo blanco nítido
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Marco exterior para sticker físico
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      // Dibujar QR centrado
      ctx.drawImage(img, 60, 40, 480, 480);

      // Línea divisoria suave
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(60, 535);
      ctx.lineTo(540, 535);
      ctx.stroke();

      // Referencia del producto justo debajo del QR
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 30px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`REF: ${prod.sku || prod.id}`, canvas.width / 2, 575);

      // Nombre de la empresa justo debajo de la referencia
      ctx.fillStyle = '#1e293b';
      ctx.font = '900 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.letterSpacing = '2px';
      ctx.fillText('DISEÑO TU ESPACIO', canvas.width / 2, 615);

      // Nombre del producto y categoría como contexto
      ctx.fillStyle = '#64748b';
      ctx.font = '500 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      const truncatedName = prod.name.length > 38 ? `${prod.name.substring(0, 36)}...` : prod.name;
      ctx.fillText(truncatedName, canvas.width / 2, 655);

      // Descargar archivo PNG
      const downloadUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = `QR-${prod.sku || prod.slug || prod.id}-DisenoTuEspacio.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    };
    img.src = rawQr;
  };

  const handleCopyLink = async (prod: Product) => {
    const shortId = (prod.sku && prod.sku.trim().length > 0) ? prod.sku.trim() : (prod.slug || prod.id);
    const url = `${window.location.origin}/p/${encodeURIComponent(shortId)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(prod.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (err) {
      console.error('Error al copiar enlace:', err);
    }
  };

  const isMultiple = itemsToRender.length > 1;

  const modalContent = (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5 bg-black/65"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`relative w-full ${isMultiple ? 'max-w-4xl' : 'max-w-lg'} max-h-[90vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-neutral-200 overflow-hidden font-sans`}
      >
        
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-200 bg-neutral-900 text-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-white border border-white/15">
              <QrCode className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold flex items-center gap-2">
                Ruteo Físico & Etiquetas QR
                {isMultiple && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-amber-400 text-neutral-950 font-bold">
                    {itemsToRender.length} Productos
                  </span>
                )}
              </h2>
              <p className="text-xs text-neutral-300 font-light">
                Generación automática de códigos para etiquetado en bodega, showroom y despacho.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white text-neutral-950 hover:bg-neutral-100 font-bold text-xs uppercase tracking-wider transition-colors shadow-sm cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir {isMultiple ? `Todas (${itemsToRender.length})` : 'Etiqueta'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-neutral-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body: Scrollable */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-neutral-50/70 space-y-6">
          
          {/* Print Container ID */}
          <div id="print-area-qr-labels" className={`grid grid-cols-1 ${isMultiple ? 'md:grid-cols-2' : ''} gap-5`}>
            {itemsToRender.map((item) => {
              const qrImage = qrMap[item.id];
              const wStock = item.warehouse_stock ?? 0;
              const sStock = item.store_stock ?? 0;
              const bStock = item.web_stock ?? 0;
              const totalStock = wStock + sStock + bStock > 0 ? wStock + sStock + bStock : item.stock;

              return (
                <div
                  key={item.id}
                  className="print-label-item bg-white border border-neutral-200 rounded-xl p-4 sm:p-5 shadow-sm flex flex-col justify-between space-y-4 text-neutral-900"
                >
                  {/* Top Branding & SKU Bar */}
                  <div className="flex items-start justify-between border-b border-neutral-200 pb-3">
                    <div>
                      <span className="text-[10px] font-mono font-extrabold uppercase tracking-[0.25em] text-neutral-500 block">
                        DISEÑO TU ESPACIO
                      </span>
                      <span className="text-[11px] font-mono font-bold text-neutral-800 bg-neutral-100 px-2 py-0.5 rounded border border-neutral-200 mt-0.5 inline-block">
                        SKU: {item.sku || 'N/A'}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wider block">
                        {item.category}
                      </span>
                      <span className="text-sm font-bold text-neutral-950 font-mono">
                        {formatCOP(item.price)}
                      </span>
                    </div>
                  </div>

                  {/* Center: QR Code + Product Meta */}
                  <div className="flex items-center gap-4">
                    <div className="w-32 sm:w-36 shrink-0 flex flex-col items-center">
                      <div className="w-full aspect-square bg-white border border-neutral-300 rounded-lg p-1.5 flex items-center justify-center shadow-2xs">
                        {qrImage ? (
                          <img
                            src={qrImage}
                            alt={`QR ${item.name}`}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <div className="animate-pulse text-xs text-neutral-400 font-mono text-center">
                            Generando QR...
                          </div>
                        )}
                      </div>
                      {/* Referencia y Nombre de Empresa Justo Debajo del QR */}
                      <div className="mt-1.5 text-center w-full px-0.5">
                        <span className="block text-[10px] sm:text-[10.5px] font-mono font-black text-neutral-900 tracking-tight uppercase truncate">
                          REF: {item.sku || item.id}
                        </span>
                        <span className="block text-[8px] sm:text-[8.5px] font-sans font-extrabold uppercase tracking-[0.18em] text-neutral-600 truncate mt-0.5">
                          DISEÑO TU ESPACIO
                        </span>
                      </div>
                    </div>

                    <div className="flex-1 min-w-0 space-y-2 text-left">
                      <h3 className="text-sm sm:text-base font-bold text-neutral-900 leading-snug line-clamp-2">
                        {item.name}
                      </h3>

                      {/* Physical Location Stocks for Routing */}
                      <div className="space-y-1 text-xs">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block">
                          Ruteo de Inventario Físico:
                        </span>
                        <div className="grid grid-cols-3 gap-1 text-[11px] font-mono">
                          <div className="bg-neutral-50 border border-neutral-200 rounded p-1 text-center">
                            <span className="text-[9px] text-neutral-500 block">🏭 BODEGA</span>
                            <strong className="text-neutral-900">{wStock} u.</strong>
                          </div>
                          <div className="bg-neutral-50 border border-neutral-200 rounded p-1 text-center">
                            <span className="text-[9px] text-neutral-500 block">🏬 TIENDA</span>
                            <strong className="text-neutral-900">{sStock} u.</strong>
                          </div>
                          <div className="bg-neutral-50 border border-neutral-200 rounded p-1 text-center">
                            <span className="text-[9px] text-neutral-500 block">🌐 WEB</span>
                            <strong className="text-neutral-900">{bStock} u.</strong>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-neutral-500 pt-1">
                        <span>Garantía: {item.warranty || '3 años'}</span>
                        <span className="font-bold text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                          Total: {totalStock} u.
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Bottom: Quick Actions (Hidden in Print) */}
                  <div className="pt-3 border-t border-neutral-100 flex items-center justify-between gap-2 print:hidden">
                    <button
                      type="button"
                      onClick={() => handleDownloadQR(item)}
                      className="inline-flex items-center gap-1 text-xs text-neutral-600 hover:text-black font-medium transition-colors"
                      title="Descargar imagen PNG del QR"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>PNG</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopyLink(item)}
                      className="inline-flex items-center gap-1 text-xs text-neutral-600 hover:text-black font-medium transition-colors"
                      title="Copiar URL directa al portapapeles"
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-emerald-700 font-bold">Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copiar URL</span>
                        </>
                      )}
                    </button>

                    <a
                      href={`/product/${item.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-neutral-600 hover:text-black font-medium transition-colors ml-auto"
                    >
                      <span>Ver Ficha</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Logistics Guidance Tip Box */}
          <div className="bg-amber-50/80 border border-amber-200/80 rounded-xl p-4 text-xs text-amber-950 flex items-start gap-3 print:hidden">
            <PackageCheck className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <strong className="font-bold block">
                Instrucciones para Ruteo y Rotulado Físico:
              </strong>
              <p className="text-amber-900 leading-relaxed font-light">
                Al hacer clic en <strong>Imprimir</strong>, se genera una hoja limpia exclusiva con el <strong>código QR en tamaño grande</strong>, el <strong>número de referencia (SKU)</strong> y el nombre <strong>DISEÑO TU ESPACIO</strong> debajo, en 1 sola página por producto lista para impresora normal o térmica.
              </p>
            </div>
          </div>

        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 border-t border-neutral-200 bg-white flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-500">
          <div>
            URL Directa Optimizada: <code className="font-mono text-neutral-800">{window.location.origin}/p/[sku]</code> (Matriz simplificada con pocos cuadros)
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-neutral-300 text-neutral-700 hover:bg-neutral-50 font-bold uppercase tracking-wider text-[11px] transition-colors cursor-pointer"
            >
              Cerrar
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-neutral-900 hover:bg-black text-white font-bold uppercase tracking-wider text-[11px] transition-colors cursor-pointer shadow-sm"
            >
              <Printer className="w-4 h-4 text-amber-400" />
              <span>Imprimir Etiquetas Físicas</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
};
