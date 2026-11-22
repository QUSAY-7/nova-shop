// @ts-nocheck
import React, { useState } from 'react';
import { ShoppingBag, Check, X, Shirt, Box, Rotate3d, Compass } from 'lucide-react';

interface StageAngle {
  angle: string;
  label: string;
  url: string;
}

interface FashionAsset {
  id: string;
  product_id: string;
  asset_type: string;
  image_url: string;
  stage_angles?: StageAngle[];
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

interface LedgeShoePedestalProps {
  assets: FashionAsset[];
  onAddToCart: (product: any, selectedSize?: string) => void;
  onOpenFittingRoom: () => void;
  onClose: () => void;
}

export const LedgeShoePedestal: React.FC<LedgeShoePedestalProps> = ({
  assets,
  onAddToCart,
  onOpenFittingRoom,
  onClose,
}) => {
  // Find shoe stage asset
  const shoeAsset = assets.find((a) => a.asset_type === 'shoe_stage') || assets[0];
  const shoeProduct = shoeAsset?.products;

  const defaultAngles: StageAngle[] = [
    {
      angle: 'side',
      label: 'المنظور الجانبي',
      url: shoeAsset?.image_url || 'https://images.unsplash.com/photo-1552346154-21d32810aba3?auto=format&fit=crop&w=1000&q=85',
    },
    {
      angle: 'top_angle',
      label: 'المنظور العلوي 45°',
      url: 'https://images.unsplash.com/photo-1584735935682-2f2b69dff9d2?auto=format&fit=crop&w=1000&q=85',
    },
    {
      angle: 'pedestal',
      label: 'على المنصة المعمارية',
      url: 'https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?auto=format&fit=crop&w=1000&q=85',
    },
  ];

  const angles = shoeAsset?.stage_angles && shoeAsset.stage_angles.length > 0
    ? shoeAsset.stage_angles
    : defaultAngles;

  const [activeAngleIndex, setActiveAngleIndex] = useState(0);
  const [selectedSize, setSelectedSize] = useState('42');
  const [isAdded, setIsAdded] = useState(false);

  const shoeSizes = ['40', '41', '42', '43', '44', '45'];

  const handleAdd = () => {
    if (!shoeProduct) return;
    onAddToCart(shoeProduct, selectedSize);
    setIsAdded(true);
    setTimeout(() => setIsAdded(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/95 backdrop-blur-xl overflow-hidden text-neutral-100 select-none">
      {/* Architectural Concrete / Stone Background */}
      <div 
        className="absolute inset-0 bg-cover bg-center opacity-30 filter contrast-125"
        style={{
          backgroundImage: `radial-gradient(ellipse at 50% 30%, rgba(240, 230, 215, 0.15) 0%, rgba(10, 10, 10, 0.95) 100%), url('https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=1920&q=80')`
        }}
      />

      {/* Top Header */}
      <div className="absolute top-0 left-0 right-0 p-6 flex justify-between items-center z-30 bg-gradient-to-b from-black/80 to-transparent">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-neutral-800 border border-neutral-700 flex items-center justify-center shadow-inner">
            <Box className="w-5 h-5 text-amber-300" />
          </div>
          <div>
            <h2 className="text-sm font-semibold tracking-widest uppercase text-neutral-200">
              LEDGE &bull; SNEAKER PEDESTAL
            </h2>
            <p className="text-xs text-neutral-400">معرض الأحذية المعماري المضيء</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={onOpenFittingRoom}
            className="flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-full bg-neutral-800/80 hover:bg-neutral-700/80 border border-neutral-600/60 transition-all shadow-lg hover:border-amber-400/60 text-neutral-200"
          >
            <Shirt className="w-4 h-4 text-amber-400" />
            <span>تبديل إلى غرفة القياس (VARDE)</span>
          </button>

          <button
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-neutral-800/80 hover:bg-neutral-700 text-neutral-300 hover:text-white flex items-center justify-center border border-neutral-700 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Pedestal Stage */}
      <div className="relative w-full h-full max-w-6xl flex flex-col lg:flex-row items-center justify-center px-6 pt-16 pb-12 gap-12 z-20">
        {/* Left Side: 3D Shoe Showcase Stage */}
        <div className="relative flex-1 flex flex-col items-center justify-center w-full max-w-lg">
          {/* Spotlight Effect from Ceiling */}
          <div className="absolute -top-32 w-72 h-72 bg-amber-100/10 rounded-full filter blur-3xl pointer-events-none" />

          {/* Floating Shoe Display Container */}
          <div className="relative w-full aspect-square max-w-md rounded-3xl overflow-hidden bg-neutral-900/60 border border-white/10 shadow-[0_20px_60px_rgba(0,0,0,0.8)] backdrop-blur-md flex items-center justify-center p-8 group">
            {angles.map((ang, idx) => (
              <img
                key={ang.angle}
                src={ang.url}
                alt={ang.label}
                className={`absolute inset-0 w-full h-full object-contain p-6 transition-all duration-700 ease-out ${
                  idx === activeAngleIndex
                    ? 'opacity-100 scale-100 rotate-0'
                    : 'opacity-0 scale-95 -rotate-3 pointer-events-none'
                }`}
              />
            ))}

            {/* Glowing Illuminated Pedestal Base beneath the shoe */}
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 w-48 h-3 bg-amber-400/30 rounded-full filter blur-md" />
            <div className="absolute bottom-5 left-1/2 -translate-x-1/2 w-40 h-1 bg-white/50 rounded-full" />
          </div>

          {/* Angle Switcher Pills */}
          <div className="flex items-center gap-2 mt-6 bg-black/40 p-1.5 rounded-2xl border border-white/10 backdrop-blur-md">
            <Rotate3d className="w-4 h-4 text-amber-400 ml-2" />
            {angles.map((ang, idx) => (
              <button
                key={ang.angle}
                onClick={() => setActiveAngleIndex(idx)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${
                  idx === activeAngleIndex
                    ? 'bg-amber-400 text-black font-semibold shadow-md'
                    : 'text-neutral-400 hover:text-white hover:bg-white/10'
                }`}
              >
                {ang.label}
              </button>
            ))}
          </div>
        </div>

        {/* Right Side: Architectural Product Card & Purchase Station */}
        <div className="w-full max-w-md rounded-3xl bg-neutral-900/80 border border-white/15 p-8 backdrop-blur-2xl shadow-2xl flex flex-col gap-6">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold tracking-widest uppercase text-amber-400">
                LEDGE ARCHITECTURAL SERIES
              </span>
              <span className="text-xs text-neutral-400">
                متوفر في مخزن VEXO
              </span>
            </div>
            <h1 className="text-2xl font-bold text-white tracking-tight">
              {shoeProduct?.title || 'Air Jordan 1 High OG'}
            </h1>
            <div className="flex items-baseline gap-3 mt-2">
              <span className="text-2xl font-black text-amber-300">
                {shoeProduct?.price} د.ل
              </span>
              {shoeProduct?.compare_at_price && (
                <span className="text-sm text-neutral-500 line-through">
                  {shoeProduct.compare_at_price} د.ل
                </span>
              )}
            </div>
          </div>

          <p className="text-xs text-neutral-400 leading-relaxed">
            {shoeProduct?.description ||
              'حذاء رياضي أيقوني بجلد ناعم عالي الجودة مع وسادة هوائية توفر أقصى درجات الراحة والثبات.'}
          </p>

          {/* Size Selector Grid */}
          <div>
            <div className="flex justify-between items-center mb-2.5">
              <span className="text-xs font-medium text-neutral-300">
                المقاس المتاح (EU)
              </span>
              <span className="text-[11px] text-amber-400/80">دليل القياسات الأوروبية</span>
            </div>
            <div className="grid grid-cols-6 gap-2">
              {shoeSizes.map((sz) => (
                <button
                  key={sz}
                  onClick={() => setSelectedSize(sz)}
                  className={`py-2 rounded-xl text-xs font-bold transition-all border ${
                    selectedSize === sz
                      ? 'bg-white text-black border-white shadow-lg scale-105'
                      : 'bg-black/40 text-neutral-300 border-white/10 hover:border-white/30 hover:bg-white/5'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          {/* Luxury Specifications */}
          <div className="border-t border-white/10 pt-4 grid grid-cols-2 gap-4 text-xs">
            <div>
              <p className="text-neutral-500">الخامات</p>
              <p className="text-neutral-200 font-medium mt-0.5">جلد طبيعي 100%</p>
            </div>
            <div>
              <p className="text-neutral-500">التوصيل السريع</p>
              <p className="text-neutral-200 font-medium mt-0.5">خلال 24-48 ساعة</p>
            </div>
          </div>

          {/* Add To Cart CTA */}
          <button
            onClick={handleAdd}
            className={`w-full py-4 rounded-2xl font-bold text-xs tracking-wider uppercase transition-all duration-300 flex items-center justify-center gap-2.5 shadow-2xl ${
              isAdded
                ? 'bg-emerald-500 text-white'
                : 'bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 text-black hover:opacity-95 hover:scale-[1.02] active:scale-98 shadow-amber-500/20'
            }`}
          >
            {isAdded ? (
              <>
                <Check className="w-4 h-4" />
                <span>تمت إضافة الحذاء إلى السلة!</span>
              </>
            ) : (
              <>
                <ShoppingBag className="w-4 h-4" />
                <span>شراء فوري &bull; {shoeProduct?.price} د.ل</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
