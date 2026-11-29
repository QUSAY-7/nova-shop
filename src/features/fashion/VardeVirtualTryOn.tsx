// @ts-nocheck
import React, { useMemo, useState } from "react";
import { Sparkles, ShoppingBag, Check, X, Layers, RotateCw, Eye, Footprints, Shirt, User } from "lucide-react";
import {
  Mannequin3DCanvas,
  CameraPreset,
  TopGarmentStyle,
  ShoeGarmentStyle,
  MannequinGender,
} from "./Mannequin3DCanvas";

interface VardeVirtualTryOnProps {
  assets: any[];
  products?: any[];
  onAddToCart: (product: any, selectedSize?: string, selectedColor?: string) => void;
  onOpenSneakerStage: () => void;
  onClose: () => void;
}

const TOP_COLORS = [
  { name: "Olive Green", label: "زيتوني", hex: "#4a5d46" },
  { name: "Navy Blue", label: "كحلي", hex: "#1e293b" },
  { name: "Charcoal Black", label: "أسود فحمي", hex: "#262626" },
  { name: "Stone Cream", label: "بيج عاجي", hex: "#d6cec2" },
  { name: "Burgundy", label: "عنابي", hex: "#6b2130" },
];

const PANTS_COLORS = [
  { name: "Charcoal", label: "رمادي فحمي", hex: "#374151" },
  { name: "Jet Black", label: "أسود", hex: "#171717" },
  { name: "Deep Navy", label: "كحلي", hex: "#1e3a5f" },
  { name: "Khaki Sand", label: "كاكي", hex: "#9c8566" },
  { name: "Off White", label: "أبيض عاجي", hex: "#e5e0d8" },
];

const SHOE_COLORS = [
  { name: "Black / Red / White", label: "أسود / أحمر", main: "#1c1917", accent: "#b91c1c" },
  { name: "Triple White", label: "أبيض ناصع", main: "#f3f4f6", accent: "#d1d5db" },
  { name: "Royal / Black", label: "أزرق / أسود", main: "#1d4ed8", accent: "#111827" },
  { name: "Mocha / Sail", label: "موكا / بيج", main: "#78553a", accent: "#e7e5e4" },
];

export const VardeVirtualTryOn: React.FC<VardeVirtualTryOnProps> = ({
  assets = [],
  products = [],
  onAddToCart,
  onOpenSneakerStage,
  onClose,
}) => {
  // Build Tops & Shoes lists from store products first, falling back to fashion_assets
  const { topItems, shoeItems } = useMemo(() => {
    const isShoeCat = (cat: string, title: string) =>
      /foot|shoe|sneaker|حذاء|أحذية|سنيكر/i.test(`${cat || ""} ${title || ""}`);

    const allProducts = products.length > 0
      ? products
      : assets.map((a) => a.products).filter(Boolean);

    const uniqueById = Array.from(new Map(allProducts.map((p) => [p.id, p])).values());

    const tops = uniqueById.filter((p) => !isShoeCat(p.category, p.title));
    const shoes = uniqueById.filter((p) => isShoeCat(p.category, p.title));

    return { topItems: tops, shoeItems: shoes };
  }, [products, assets]);

  const [selectedTopIdx, setSelectedTopIdx] = useState(0);
  const [selectedShoeIdx, setSelectedShoeIdx] = useState(0);

  const [topSize, setTopSize] = useState("M");
  const [topColor, setTopColor] = useState(TOP_COLORS[0]);
  const [pantsColor, setPantsColor] = useState(PANTS_COLORS[0]);
  const [shoeSize, setShoeSize] = useState("42");
  const [shoeColor, setShoeColor] = useState(SHOE_COLORS[0]);

  const [mannequinGender, setMannequinGender] = useState<MannequinGender>("male");
  const [topStyleOverride, setTopStyleOverride] = useState<TopGarmentStyle | null>(null);
  const [shoeStyleOverride, setShoeStyleOverride] = useState<ShoeGarmentStyle | null>(null);

  const [autoRotate, setAutoRotate] = useState(true);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("front");
  const [presetTrigger, setPresetTrigger] = useState(0);
  const [outfitAdded, setOutfitAdded] = useState(false);

  const currentTop = topItems[selectedTopIdx] || null;
  const currentShoe = shoeItems[selectedShoeIdx] || null;

  const detectedTopStyle: TopGarmentStyle = useMemo(() => {
    const label = `${currentTop?.category || ""} ${currentTop?.title || ""}`.toLowerCase();
    if (/hoodie|sweatshirt|هودي|بلوفر|سويت/.test(label)) return "hoodie";
    if (/t-shirt|tshirt|tee|تيشيرت|تي شيرت/.test(label)) return "tshirt";
    if (/shirt|polo|قميص|بولو/.test(label)) return "shirt";
    return "jacket";
  }, [currentTop]);

  const detectedShoeStyle: ShoeGarmentStyle = useMemo(() => {
    const label = `${currentShoe?.category || ""} ${currentShoe?.title || ""}`.toLowerCase();
    if (/formal|oxford|loafer|boot|رسمي|كلاسيك|لوفر/.test(label)) return "formal";
    return "sneaker";
  }, [currentShoe]);

  const topStyle = topStyleOverride ?? detectedTopStyle;
  const shoeStyle = shoeStyleOverride ?? detectedShoeStyle;

  const totalOutfitPrice = Number(currentTop?.price || 0) + Number(currentShoe?.price || 0);

  const selectPreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    setPresetTrigger((n) => n + 1);
  };

  const handleAddFullOutfit = () => {
    if (currentTop) {
      onAddToCart(currentTop, topSize, topColor.name);
    }
    if (currentShoe) {
      onAddToCart(currentShoe, shoeSize, shoeColor.name);
    }
    setOutfitAdded(true);
    setTimeout(() => setOutfitAdded(false), 2200);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/92 backdrop-blur-xl flex flex-col text-white overflow-y-auto md:overflow-hidden"
      dir="rtl"
    >
      {/* Top Bar */}
      <header className="flex items-center justify-between px-4 md:px-8 py-3.5 border-b border-white/10 bg-neutral-950/90 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-amber-300" />
          </div>
          <div>
            <h2 className="text-sm md:text-base font-bold tracking-wide text-amber-300">
              غرفة القياس التفاعلية 3D (VARDE)
            </h2>
            <p className="text-[11px] text-neutral-400">
              اسحب الشخصية للتدوير 360° — نسّق الملابس والأحذية كقيافة واحدة
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Male / Female Mannequin Switcher */}
          <div className="flex items-center bg-neutral-900 border border-white/15 rounded-xl p-1">
            {(
              [
                { id: "male", label: "رجالي" },
                { id: "female", label: "نسائي" },
              ] as const
            ).map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setMannequinGender(g.id)}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  mannequinGender === g.id
                    ? "bg-amber-400 text-black shadow-sm"
                    : "text-neutral-300 hover:text-white"
                }`}
              >
                <User className="w-3.5 h-3.5" />
                <span>{g.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onOpenSneakerStage}
            className="hidden sm:flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 border border-neutral-600 text-xs font-semibold transition cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 text-amber-400" />
            <span>منصة السنيكرز</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main Content: 3D Character + Outfit Controls */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 md:p-6 max-w-7xl w-full mx-auto overflow-y-auto">
        {/* Right/Center: 3D Stage */}
        <div className="lg:col-span-7 relative bg-neutral-900/70 border border-white/10 rounded-3xl p-2 flex flex-col min-h-[400px] lg:min-h-0">
          <Mannequin3DCanvas
            gender={mannequinGender}
            topColor={topColor.hex}
            topStyle={topStyle}
            pantsColor={pantsColor.hex}
            shoeColor={shoeColor.main}
            shoeAccentColor={shoeColor.accent}
            shoeStyle={shoeStyle}
            autoRotate={autoRotate}
            cameraPreset={cameraPreset}
            presetTrigger={presetTrigger}
          />

          {/* Camera Controls Overlay */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 bg-black/60 backdrop-blur-md rounded-2xl border border-white/10 mt-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: "front", label: "أمام" },
                { id: "side", label: "جانب" },
                { id: "back", label: "خلف" },
                { id: "shoes", label: "الحذاء" },
              ].map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => selectPreset(btn.id as CameraPreset)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                    cameraPreset === btn.id
                      ? "bg-amber-400 text-black"
                      : "bg-white/10 hover:bg-white/20 text-neutral-200"
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setAutoRotate((v) => !v)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                autoRotate
                  ? "bg-amber-400/20 text-amber-300 border border-amber-400/40"
                  : "bg-white/10 text-neutral-300"
              }`}
            >
              <RotateCw className={`w-3.5 h-3.5 ${autoRotate ? "animate-spin" : ""}`} />
              <span>{autoRotate ? "دوران تلقائي: مفعل" : "دوران تلقائي: متوقف"}</span>
            </button>
          </div>
        </div>

        {/* Left: Outfit Configurator */}
        <div className="lg:col-span-5 flex flex-col gap-3.5 overflow-y-auto pr-0.5">
          {/* 1. Top Garment Selector */}
          <div className="bg-neutral-900/90 border border-white/10 rounded-2xl p-4">
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-2 text-amber-300 text-xs font-bold">
                <Shirt className="w-4 h-4" />
                <span>1. القطعة العلوية (جاكيت / قميص)</span>
              </div>
              {currentTop && (
                <span className="text-xs font-bold text-white">{currentTop.price} د.ل</span>
              )}
            </div>

            {topItems.length > 0 ? (
              <div className="grid grid-cols-1 gap-1.5 max-h-36 overflow-y-auto mb-3">
                {topItems.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedTopIdx(idx);
                      setTopStyleOverride(null);
                    }}
                    className={`flex items-center justify-between px-3 py-2 rounded-xl text-right text-xs transition cursor-pointer border ${
                      selectedTopIdx === idx
                        ? "bg-amber-400/15 border-amber-400 text-white"
                        : "bg-white/5 border-transparent hover:bg-white/10 text-neutral-300"
                    }`}
                  >
                    <span className="font-semibold truncate">{item.title}</span>
                    <span className="text-amber-300 font-bold shrink-0 mr-2">{item.price} د.ل</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs text-neutral-400 mb-3">لا توجد ملابس مضافة في المتجر حالياً (عرض افتراضي).</p>
            )}

            {/* 3D Garment Template Switcher */}
            <div className="flex items-center gap-1.5 mb-2.5 flex-wrap">
              <span className="text-[11px] text-neutral-400 ml-1">القصة 3D:</span>
              {(
                [
                  { id: "jacket", label: "جاكيت" },
                  { id: "hoodie", label: "هودي" },
                  { id: "shirt", label: "قميص" },
                  { id: "tshirt", label: "تيشيرت" },
                ] as const
              ).map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setTopStyleOverride(tpl.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                    topStyle === tpl.id
                      ? "bg-amber-400/20 text-amber-300 border border-amber-400/50"
                      : "bg-white/5 text-neutral-300 hover:bg-white/10 border border-transparent"
                  }`}
                >
                  {tpl.label}
                </button>
              ))}
            </div>

            {/* Top Color + Size */}
            <div className="flex items-center gap-1.5 mb-2.5">
              <span className="text-[11px] text-neutral-400 ml-1">شكل الحذاء 3D:</span>
              {(
                [
                  { id: "sneaker", label: "سنيكرز" },
                  { id: "formal", label: "كلاسيكي" },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setShoeStyleOverride(st.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                    shoeStyle === st.id
                      ? "bg-amber-400/20 text-amber-300 border border-amber-400/50"
                      : "bg-white/5 text-neutral-300 hover:bg-white/10 border border-transparent"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
              <div className="flex items-center gap-1.5">
                {TOP_COLORS.map((c) => (
                  <button
                    key={c.name}
                    type="button"
                    title={c.label}
                    onClick={() => setTopColor(c)}
                    className={`w-6 h-6 rounded-full border-2 transition cursor-pointer ${
                      topColor.name === c.name ? "border-amber-400 scale-110" : "border-white/25"
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
              <div className="flex items-center gap-1">
                {["S", "M", "L", "XL"].map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setTopSize(sz)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      topSize === sz ? "bg-amber-400 text-black" : "bg-white/10 text-neutral-300"
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 2. Trousers Color Selector */}
          <div className="bg-neutral-900/90 border border-white/10 rounded-2xl p-4">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2 text-amber-300 text-xs font-bold">
                <Eye className="w-4 h-4" />
                <span>2. لون البنطلون (لتنسيق القيافة)</span>
              </div>
              <span className="text-[11px] text-neutral-400">{pantsColor.label}</span>
            </div>
            <div className="flex items-center gap-2">
              {PANTS_COLORS.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  title={p.label}
                  onClick={() => setPantsColor(p)}
                  className={`w-7 h-7 rounded-full border-2 transition cursor-pointer ${
                    pantsColor.name === p.name ? "border-amber-400 scale-110" : "border-white/25"
                  }`}
                  style={{ backgroundColor: p.hex }}
                />
              ))}
            </div>
          </div>

          {/* 3. Footwear Selector */}
          <div className="bg-neutral-900/90 border border-white/10 rounded-2xl p-4">
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-2 text-amber-300 text-xs font-bold">
                <Footprints className="w-4 h-4" />
                <span>3. الحذاء (السنيكرز)</span>
              </div>
              {currentShoe && (
                <span className="text-xs font-bold text-white">{currentShoe.price} د.ل</span>
              )}
            </div>

            {shoeItems.length > 0 ? (
              <div className="grid grid-cols-1 gap-1.5 max-h-28 overflow-y-auto mb-3">
                {shoeItems.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedShoeIdx(idx);
                      setShoeStyleOverride(null);
                    }}
                    className={`flex items-center justify-between px-3 py-2 rounded-xl text-right text-xs transition cursor-pointer border ${
                      selectedShoeIdx === idx
                        ? "bg-amber-400/15 border-amber-400 text-white"
                        : "bg-white/5 border-transparent hover:bg-white/10 text-neutral-300"
                    }`}
                  >
                    <span className="font-semibold truncate">{item.title}</span>
                    <span className="text-amber-300 font-bold shrink-0 mr-2">{item.price} د.ل</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs text-neutral-400 mb-3">لا توجد أحذية مضافة في المتجر حالياً (عرض افتراضي).</p>
            )}

            <div className="flex items-center gap-1.5 mb-2.5">
              <span className="text-[11px] text-neutral-400 ml-1">شكل الحذاء 3D:</span>
              {(
                [
                  { id: "sneaker", label: "سنيكرز" },
                  { id: "formal", label: "كلاسيكي" },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setShoeStyleOverride(st.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                    shoeStyle === st.id
                      ? "bg-amber-400/20 text-amber-300 border border-amber-400/50"
                      : "bg-white/5 text-neutral-300 hover:bg-white/10 border border-transparent"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
              <div className="flex items-center gap-1.5">
                {SHOE_COLORS.map((sc) => (
                  <button
                    key={sc.name}
                    type="button"
                    title={sc.label}
                    onClick={() => setShoeColor(sc)}
                    className={`w-6 h-6 rounded-full border-2 transition cursor-pointer overflow-hidden flex ${
                      shoeColor.name === sc.name ? "border-amber-400 scale-110" : "border-white/25"
                    }`}
                  >
                    <span className="w-1/2 h-full" style={{ backgroundColor: sc.main }} />
                    <span className="w-1/2 h-full" style={{ backgroundColor: sc.accent }} />
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1">
                {["40", "41", "42", "43", "44"].map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setShoeSize(sz)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      shoeSize === sz ? "bg-amber-400 text-black" : "bg-white/10 text-neutral-300"
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Add Full Outfit to Cart */}
          <div className="bg-gradient-to-r from-amber-500/15 to-amber-400/5 border border-amber-400/35 rounded-2xl p-4 mt-auto">
            <div className="flex items-center justify-between mb-3">
              <div>
                <p className="text-xs text-neutral-300">إجمالي القيافة المختارة</p>
                <p className="text-lg font-extrabold text-amber-300">
                  {totalOutfitPrice > 0 ? `${totalOutfitPrice} د.ل` : "عرض تفاعلي"}
                </p>
              </div>
              <div className="text-left text-[11px] text-neutral-400">
                {currentTop ? `علوي: ${topSize}` : ""}
                {currentTop && currentShoe ? " • " : ""}
                {currentShoe ? `حذاء: ${shoeSize}` : ""}
              </div>
            </div>

            <button
              type="button"
              disabled={!currentTop && !currentShoe}
              onClick={handleAddFullOutfit}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 disabled:opacity-40 text-black font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 transition cursor-pointer"
            >
              {outfitAdded ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>تمت إضافة القيافة للسلة بنجاح</span>
                </>
              ) : (
                <>
                  <ShoppingBag className="w-4 h-4" />
                  <span>إضافة الطقم الكامل للسلة</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
