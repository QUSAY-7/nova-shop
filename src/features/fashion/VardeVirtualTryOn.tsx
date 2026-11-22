// @ts-nocheck
import React, { useState } from 'react';
import { Sparkles, ShoppingBag, Check, ChevronLeft, ChevronRight, X, Layers, Eye } from 'lucide-react';

interface FashionAsset {
  id: string;
  product_id: string;
  asset_type: string;
  image_url: string;
  wear_with_ids?: string[];
  products: {
    id: string;
    title: string;
    price: number;
    compare_at_price?: number;
    category: string;
    images: string[];
    description?: string;
  };
}

interface VardeVirtualTryOnProps {
  assets: FashionAsset[];
  onAddToCart: (product: any, selectedSize?: string, selectedColor?: string) => void;
  onOpenSneakerStage: () => void;
  onClose: () => void;
}

export const VardeVirtualTryOn: React.FC<VardeVirtualTryOnProps> = ({
  assets,
  onAddToCart,
  onOpenSneakerStage,
  onClose,
}) => {
  // Filter only mannequin garments
  const garmentAssets = assets.filter((a) => a.asset_type === 'mannequin_garment');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [selectedSize, setSelectedSize] = useState('M');
  const [selectedColor, setSelectedColor] = useState('Olive Green');
  const [isAdded, setIsAdded] = useState(false);

  const currentAsset = garmentAssets[selectedIndex] || garmentAssets[0];
  const currentProduct = currentAsset?.products;

  const sizes = ['S', 'M', 'L', 'XL'];
  const colors = [
    { name: 'Olive Green', hex: '#556B2F' },
    { name: 'Navy Blue', hex: '#1B263B' },
    { name: 'Sky Blue', hex: '#87CEEB' },
    { name: 'Sand Beige', hex: '#D2B48C' },
  ];

  const handleNext = () => {
    setSelectedIndex((prev) => (prev + 1) % garmentAssets.length);
  };

  const handlePrev = () => {
    setSelectedIndex((prev) => (prev - 1 + garmentAssets.length) % garmentAssets.length);
  };

  const handleAdd = () => {
    if (!currentProduct) return;
    onAddToCart(currentProduct, selectedSize, selectedColor);
    setIsAdded(true);
    setTimeout(() => setIsAdded(false), 2000);
  };

  // Find "Wear It With" matched piece
  const wearWithAsset = assets.find((a) =>
    currentAsset?.wear_with_ids?.includes(a.product_id)
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md overflow-hidden text-neutral-100 select-none">
      {/* Background Architectural Canvas */}
      <div 
        className="absolute inset-0 bg-cover bg-center opacity-25 filter blur-[2px] transition-all duration-1000 scale-105"
        style={{
          backgroundImage: `radial-gradient(circle at center, rgba(30, 27, 24, 0.4) 0%, rgba(10, 10, 10, 0.95) 100%), url('https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1920&q=80')`
        }}
      />

      {/* Top Bar Controls */}
      <div className="absolute top-0 left-0 right-0 p-6 flex justify-between items-center z-30 bg-gradient-to-b from-black/80 to-transparent">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shadow-inner">
            <Sparkles className="w-5 h-5 text-amber-300 animate-pulse" />
          </div>
          <div>
            <h2 className="text-sm font-semibold tracking-widest uppercase text-neutral-200">
              VEXO ATELIER &bull; VIRTUAL TRY-ON
            </h2>
            <p className="text-xs text-neutral-400">غرفة القياس المعمارية الفاخرة</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Button to switch to Sneaker Pedestal */}
          <button
            onClick={onOpenSneakerStage}
            className="flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-full bg-neutral-800/80 hover:bg-neutral-700/80 border border-neutral-600/60 transition-all shadow-lg hover:border-amber-400/60 text-neutral-200"
          >
            <Layers className="w-4 h-4 text-amber-400" />
            <span>معرض السنيكرز المعماري (LEDGE)</span>
          </button>

          {/* Close Button */}
          <button
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-neutral-800/80 hover:bg-neutral-700 text-neutral-300 hover:text-white flex items-center justify-center border border-neutral-700 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Central Mannequin / Model Stage */}
      <div className="relative w-full h-full max-w-5xl flex items-center justify-center px-4 pt-12 pb-24">
        {/* Soft Ambient Spotlight Halo */}
        <div className="absolute w-[450px] h-[650px] bg-gradient-to-t from-amber-500/10 via-amber-200/5 to-transparent rounded-full filter blur-3xl pointer-events-none" />

        {/* The Center Model Figure with Instant Smooth Cross-Fade */}
        <div className="relative h-[65vh] md:h-[75vh] w-auto aspect-[3/4] max-w-md rounded-3xl overflow-hidden shadow-2xl border border-white/10 bg-neutral-900/60 backdrop-blur-sm group">
          {garmentAssets.map((asset, idx) => (
            <img
              key={asset.id}
              src={asset.image_url}
              alt={asset.products?.title}
              className={`absolute inset-0 w-full h-full object-cover object-top transition-opacity duration-500 ease-in-out ${
                idx === selectedIndex ? 'opacity-100 scale-100 z-10' : 'opacity-0 scale-98 z-0 pointer-events-none'
              }`}
            />
          ))}

          {/* Luxury Arch Vignette Overlay */}
          <div className="absolute inset-0 ring-1 ring-inset ring-white/10 rounded-3xl pointer-events-none shadow-[inset_0_0_80px_rgba(0,0,0,0.6)]" />

          {/* Prev / Next Stage Arrows */}
          <button
            onClick={handlePrev}
            className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/40 hover:bg-black/70 backdrop-blur-md border border-white/15 flex items-center justify-center text-white transition-all opacity-80 hover:opacity-100 shadow-lg"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            onClick={handleNext}
            className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/40 hover:bg-black/70 backdrop-blur-md border border-white/15 flex items-center justify-center text-white transition-all opacity-80 hover:opacity-100 shadow-lg"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Left & Right Floating Frosted Glass Cards (The VARDE Deck) */}
        <div className="hidden lg:flex absolute left-8 top-1/2 -translate-y-1/2 flex-col gap-4 z-20 max-w-[210px]">
          <span className="text-[10px] tracking-wider uppercase text-neutral-400 font-semibold px-2">
            تشكيلة الإطلالة (Capsule)
          </span>
          {garmentAssets.map((asset, idx) => {
            const isSelected = idx === selectedIndex;
            return (
              <div
                key={asset.id}
                onClick={() => setSelectedIndex(idx)}
                className={`cursor-pointer p-3 rounded-2xl border transition-all duration-300 backdrop-blur-md ${
                  isSelected
                    ? 'bg-white/15 border-amber-400/80 shadow-lg shadow-amber-500/10 scale-105'
                    : 'bg-black/40 border-white/10 hover:bg-white/10 opacity-70 hover:opacity-100'
                }`}
              >
                <div className="flex items-center gap-3">
                  <img
                    src={asset.products?.images?.[0] || asset.image_url}
                    alt={asset.products?.title}
                    className="w-12 h-12 rounded-xl object-cover border border-white/10"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-neutral-100 truncate">
                      {asset.products?.title}
                    </p>
                    <p className="text-xs font-semibold text-amber-300 mt-0.5">
                      {asset.products?.price} د.ل
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Right Side: "Pair It With" Complete Look Card */}
        {wearWithAsset && (
          <div className="hidden lg:flex absolute right-8 top-1/2 -translate-y-1/2 flex-col gap-3 z-20 max-w-[220px] p-4 rounded-2xl bg-neutral-900/70 border border-white/15 backdrop-blur-md shadow-2xl">
            <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>تنسيق الإطلالة الكاملة</span>
            </div>
            <p className="text-[11px] text-neutral-400 leading-snug">
              منسق أزياء VEXO يقترح إكمال هذا المظهر بـ:
            </p>
            <div className="rounded-xl overflow-hidden border border-white/10 bg-black/40 p-2 flex items-center gap-2.5">
              <img
                src={wearWithAsset.products?.images?.[0] || wearWithAsset.image_url}
                alt={wearWithAsset.products?.title}
                className="w-12 h-12 rounded-lg object-cover"
              />
              <div className="min-w-0">
                <p className="text-xs font-medium text-white truncate">
                  {wearWithAsset.products?.title}
                </p>
                <p className="text-xs text-amber-300 font-semibold">
                  {wearWithAsset.products?.price} د.ل
                </p>
              </div>
            </div>
            <button
              onClick={() => onAddToCart(wearWithAsset.products)}
              className="w-full py-1.5 px-3 rounded-lg text-xs font-medium bg-white/10 hover:bg-white/20 border border-white/15 text-white transition flex items-center justify-center gap-1.5"
            >
              <ShoppingBag className="w-3 h-3" />
              <span>إضافة الطقم للسلة</span>
            </button>
          </div>
        )}
      </div>

      {/* Floating Bottom Control Dock (VARDE Dock) */}
      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-30 w-full max-w-2xl px-4">
        <div className="rounded-3xl bg-neutral-900/80 backdrop-blur-xl border border-white/20 shadow-2xl p-4 flex flex-col md:flex-row items-center justify-between gap-4">
          {/* Product Meta */}
          <div className="flex items-center gap-3.5 w-full md:w-auto">
            <img
              src={currentProduct?.images?.[0] || currentAsset?.image_url}
              alt={currentProduct?.title}
              className="w-14 h-14 rounded-2xl object-cover border border-white/15 shadow-inner"
            />
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-semibold tracking-wider uppercase px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30">
                  {currentProduct?.category || 'Luxury'}
                </span>
                <span className="text-xs text-neutral-400 line-through">
                  {currentProduct?.compare_at_price ? `${currentProduct.compare_at_price} د.ل` : ''}
                </span>
              </div>
              <h3 className="text-sm font-semibold text-white mt-0.5">
                {currentProduct?.title}
              </h3>
              <p className="text-sm font-bold text-amber-300">
                {currentProduct?.price} د.ل
              </p>
            </div>
          </div>

          {/* Size & Color Swatches */}
          <div className="flex items-center gap-4 w-full md:w-auto justify-between md:justify-start">
            {/* Size Selector */}
            <div className="flex items-center gap-1 bg-black/40 p-1 rounded-xl border border-white/10">
              {sizes.map((sz) => (
                <button
                  key={sz}
                  onClick={() => setSelectedSize(sz)}
                  className={`w-8 h-8 rounded-lg text-xs font-semibold transition-all ${
                    selectedSize === sz
                      ? 'bg-white text-black shadow-md'
                      : 'text-neutral-400 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>

            {/* Color Swatch Dots */}
            <div className="flex items-center gap-1.5 bg-black/40 px-2 py-1.5 rounded-xl border border-white/10">
              {colors.map((c) => (
                <button
                  key={c.name}
                  onClick={() => setSelectedColor(c.name)}
                  title={c.name}
                  className={`w-5 h-5 rounded-full border transition-all ${
                    selectedColor === c.name
                      ? 'ring-2 ring-amber-400 ring-offset-2 ring-offset-black scale-110 border-white'
                      : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          </div>

          {/* Add to Bag CTA */}
          <button
            onClick={handleAdd}
            className={`w-full md:w-auto px-6 py-3 rounded-2xl font-semibold text-xs tracking-wider uppercase transition-all duration-300 flex items-center justify-center gap-2 shadow-xl ${
              isAdded
                ? 'bg-emerald-500 text-white'
                : 'bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black shadow-amber-500/20 hover:scale-102 active:scale-98'
            }`}
          >
            {isAdded ? (
              <>
                <Check className="w-4 h-4" />
                <span>تمت الإضافة للسلة!</span>
              </>
            ) : (
              <>
                <ShoppingBag className="w-4 h-4" />
                <span>أضف للإطلالة &bull; {currentProduct?.price} د.ل</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
