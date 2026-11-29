// @ts-nocheck
import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  ShoppingCart,
  Package,
  Search,
  Lock,
  RotateCcw,
  ShoppingBag,
  Menu,
  X,
  ShieldCheck,
  Truck,
  MessageCircle,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  Minus,
  Plus,
  Banknote,
  Landmark,
  Headphones,
  Lightbulb,
  Watch,
  CreditCard,
  Smartphone,
  LayoutGrid,
  Trash2,
  Wallet,
  WalletMinimal,
  Sparkles,
  Star,
  Flame,
} from "lucide-react";
import { supabase, CURRENT_STORE_ID } from "./supabaseClient";
import {
  LIBYA_CITIES,
  getAreasForCity,
  getDeliveryInfoForCity,
  formatDeliveryAddress,
} from "./libyaDeliveryData";
import { submitOrder, initiateEzonePayment } from "./services/orderService";
import ProductCard from "./features/products/ProductCard";
import CartDrawer from "./features/products/cart/CartDrawer";
import OrderTrackingModal from "./features/products/orders/OrderTrackingModal";
import InvoiceModal from "./features/products/orders/InvoiceModal";
import { VardeVirtualTryOn } from "./features/fashion/VardeVirtualTryOn";
import { LedgeShoePedestal } from "./features/fashion/LedgeShoePedestal";
import { Layers } from "lucide-react";

/* ---------------------------------------------------------
  إعدادات المتجر — تُجلب الآن من جدول store_settings بـ Supabase
--------------------------------------------------------- */
const MENU_ITEMS = [
  { label: "الرئيسية", href: "#home" },
  { label: "المنتجات", href: "#products" },
  { label: "لماذا نختارنا", href: "#why" },
  { label: "الأسئلة الشائعة", href: "#faq" },
  { label: "تواصل معنا", href: "#contact" },
];

/* أيقونة افتراضية حسب التصنيف — تُستخدم فقط إذا المنتج بدون صورة */
const CATEGORY_ICONS = {
  "إلكترونيات": Headphones,
  "إكسسوارات": CreditCard,
  "إضاءة": Lightbulb,
};
const getCategoryIcon = (category) => CATEGORY_ICONS[category] || LayoutGrid;

const FEATURES = [
  { icon: ShieldCheck, title: "فحص قبل الشحن", body: "كل طلب يُراجع ويُفحص قبل إرساله لك، مهما كان المنتج." },
  { icon: LayoutGrid, title: "تشكيلة متنوعة", body: "إلكترونيات، إكسسوارات، وإضاءة مختارة بعناية لكل الأذواق." },
  { icon: Truck, title: "توصيل لكل مدن ليبيا", body: "من طرابلس إلى بنغازي وسبها، شحن يصل لباب بيتك أينما كنت." },
  { icon: MessageCircle, title: "دعم واتساب مباشر", body: "أي سؤال قبل أو بعد الطلب، فريقنا يرد عليك مباشرة." },
];

const FAQ = [
  { q: "هل أقدر أتأكد من المنتج قبل الدفع؟", a: "نعم، تقدر تفحص طلبك عند الاستلام قبل الدفع إذا اخترت الدفع كاش، وإذا كان تحويل بنكي فريقنا يؤكد لك تفاصيل المنتج قبل الشحن." },
  { q: "هل تشحنون لكل مدن ليبيا؟", a: "نعم، نوصل لجميع المدن الليبية، ومدة التوصيل عادة من يوم إلى 3 أيام حسب موقعك." },
  { q: "كيف أطلب أكثر من منتج بنفس الوقت؟", a: "أضف كل منتج تريده للسلة بالكمية المطلوبة، وعند إتمام الطلب سيصلنا طلب واحد يجمعهم كلهم." },
];

/* صورة الخلفية الافتراضية للهيرو — تُستخدم إذا لم يُضف التاجر صورة مخصصة */
const DEFAULT_HERO_IMAGE =
  "https://images.unsplash.com/photo-1550009158-9ebf69173e03?auto=format&fit=crop&w=1920&q=80";

export default function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState("الكل");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("default"); // default | price-asc | price-desc
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [cart, setCart] = useState({}); // { [productId]: qty }
  const [payment, setPayment] = useState("cash");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deliveryCity, setDeliveryCity] = useState("طرابلس");
  const [deliveryArea, setDeliveryArea] = useState("سوق الجمعة");
  const [customerAddress, setCustomerAddress] = useState("");
  const [copied, setCopied] = useState(false);
  const [openFaq, setOpenFaq] = useState(0);
  const [lastOrder, setLastOrder] = useState(null);
  const [showInvoicePrompt, setShowInvoicePrompt] = useState(false);

  // ─── Upsell ما بعد الشراء ───
  const [upsellProduct, setUpsellProduct] = useState<any>(null);
  const [upsellCouponCode, setUpsellCouponCode] = useState<string>("");
  const [upsellDiscountPercent, setUpsellDiscountPercent] = useState<number>(35);
  const [upsellCopied, setUpsellCopied] = useState<boolean>(false);
  const [upsellTimer, setUpsellTimer] = useState(0);
  const upsellTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ─── تتبع السلة المهجورة — يُرسل عند إغلاق الدرج مع وجود منتجات + هاتف ───
  const abandonedCartSentRef = useRef(false);
  useEffect(() => {
    if (cartOpen) {
      abandonedCartSentRef.current = false; // إعادة ضبط عند فتح الدرج
      return;
    }
    // عند الإغلاق: إن كانت السلة بها منتجات وهاتف مُدخل ولم يكتمل طلب
    if (
      !cartOpen &&
      cartItems.length > 0 &&
      customerPhone.trim().length >= 8 &&
      !showInvoicePrompt &&
      !abandonedCartSentRef.current
    ) {
      abandonedCartSentRef.current = true;
      fetch("/api/track-cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          store_id: CURRENT_STORE_ID,
          customer_name: customerName.trim() || null,
          customer_phone: customerPhone.trim(),
          customer_city: deliveryCity || null,
          cart_items: cartItems.map((l) => ({
            title: l.product.title,
            qty: l.qty,
            price: getEffectivePrice(l.product, l.variant),
          })),
          cart_total: itemsSubtotal,
        }),
      }).catch(() => {});
    }
  }, [cartOpen]);

  // ---- بيانات المنتجات من Supabase ----
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [variantsByProduct, setVariantsByProduct] = useState({});
  const [selectedVariants, setSelectedVariants] = useState({});

  // ---- إعدادات المتجر من Supabase ----
  const [settings, setSettings] = useState(null);

  // ---- أصول تجربة الأزياء الفاخرة (VARDE & LEDGE) ----
  const [fashionAssets, setFashionAssets] = useState([]);
  const [isVardeOpen, setIsVardeOpen] = useState(false);
  const [isLedgeOpen, setIsLedgeOpen] = useState(false);

  // ---- معرض صور المنتج ----
  const [galleryProduct, setGalleryProduct] = useState(null);
  const [galleryIndex, setGalleryIndex] = useState(0);

  // ---- طلباتي (بحث آمن بالهاتف + OTP واتساب) ----
  const [myOrdersOpen, setMyOrdersOpen] = useState(false);
  const [orderTab, setOrderTab] = useState("local"); // 'local' | 'lookup'
  const [lookupPhone, setLookupPhone] = useState("");
  const [localOrders, setLocalOrders] = useState([]);
  const [myOrders, setMyOrders] = useState([]);
  const [myOrdersLoading, setMyOrdersLoading] = useState(false);
  const [myOrdersSearched, setMyOrdersSearched] = useState(false);
  const [invoiceOrder, setInvoiceOrder] = useState(null);
  // OTP واتساب
  const [otpCode, setOtpCode] = useState("");
  const [otpExpiry, setOtpExpiry] = useState(null);
  const [otpSent, setOtpSent] = useState(false);
  const [otpInput, setOtpInput] = useState("");
  const [otpVerified, setOtpVerified] = useState(false);

  // مرجع شريط التمرير للمنتجات المميزة
  const featuredScrollRef = useRef(null);
  const scrollFeatured = (direction) => {
    if (featuredScrollRef.current) {
      // التمرير في الاتجاه المطلوب (RTL يدعم left بإشارة سالبة/موجبة)
      const amount = direction === "left" ? -280 : 280;
      featuredScrollRef.current.scrollBy({ left: amount, behavior: "smooth" });
    }
  };

  // تحميل طلبات الجهاز المحفوظة تلقائياً
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("nova_customer_orders") || "[]");
      setLocalOrders(saved);
    } catch (e) {
      console.error("فشل قراءة الطلبات المحلية", e);
    }
  }, []);

  // ---- تسجيل الزيارة (مرة واحدة يومياً لكل جهاز) ----
  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    const lastVisit = localStorage.getItem("nova_last_visit");
    if (lastVisit !== today) {
      supabase.from("visits").insert([{}]).then(({ error }) => {
        if (!error) localStorage.setItem("nova_last_visit", today);
      });
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    const fetchProducts = async () => {
      setLoading(true);
      let query = supabase
        .from("products")
        .select("*")
        .order("created_at", { ascending: false });

      if (CURRENT_STORE_ID) {
        query = query.or(`store_id.eq.${CURRENT_STORE_ID},store_id.is.null`);
      }

      const { data, error } = await query;
      if (!isMounted) return;
      if (error) {
        setLoadError(error.message);
      } else {
        setProducts(data || []);
        const params = new URLSearchParams(window.location.search);
        const sharedId = params.get("product");
        if (sharedId) {
          const found = (data || []).find((p) => String(p.id) === String(sharedId));
          if (found) { setGalleryProduct(found); setGalleryIndex(0); }
        }
      }
      setLoading(false);
    };
    fetchProducts();
    return () => { isMounted = false; };
  }, []);

  useEffect(() => {
    let isMounted = true;
    const fetchVariants = async () => {
      const { data, error } = await supabase.from("product_variants").select("*");
      if (!isMounted) return;
      if (!error && data) {
        const grouped = {};
        data.forEach((v) => {
          if (!grouped[v.product_id]) grouped[v.product_id] = [];
          grouped[v.product_id].push(v);
        });
        setVariantsByProduct(grouped);
      }
    };
    fetchVariants();
    return () => { isMounted = false; };
  }, []);

  useEffect(() => {
    let isMounted = true;
    const fetchSettings = async () => {
      let query = supabase.from("store_settings").select("*");
      if (CURRENT_STORE_ID) {
        query = query.eq("store_id", CURRENT_STORE_ID);
      } else {
        query = query.eq("id", 1);
      }
      const { data, error } = await query.maybeSingle();
      if (!isMounted) return;
      if (!error && data) {
        setSettings({
          ...data,
          store_description: data.store_description || data.description || "",
          store_city: data.store_city || "",
          store_area: data.store_area || "",
          store_map_link: data.store_map_link || "",
          store_address_detail: data.store_address_detail || "",
        });
      }
    };
    fetchSettings();
    return () => { isMounted = false; };
  }, []);

  useEffect(() => {
    let isMounted = true;
    const fetchFashionAssets = async () => {
      const { data, error } = await supabase
        .from("fashion_assets")
        .select("*, products(*)")
        .eq("store_id", CURRENT_STORE_ID);
      if (!isMounted) return;
      if (!error && data) {
        setFashionAssets(data);
      }
    };
    if (settings?.store_type === "fashion" || settings?.store_type === "shoes" || settings?.fashion_experience_enabled) {
      fetchFashionAssets();
    }
    return () => { isMounted = false; };
  }, [settings]);

  // توحيد وتصحيح التصنيفات المتشابهة لتفادي تكرار "ساعات نساىية" و "ساعات نسائية"
  const cleanCategoryName = (cat) => {
    if (!cat) return "";
    let c = cat.trim();
    if (
      c === "ساعات نساىية" ||
      c === "ساعات نسايه" ||
      c === "ساعات نسائيه" ||
      c.includes("ساعات نسائ") ||
      c.includes("ساعات نساى")
    ) {
      return "ساعات نسائية";
    }
    return c;
  };

  const CATEGORIES = useMemo(() => {
    const unique = Array.from(
      new Set(products.map((p) => cleanCategoryName(p.category)).filter(Boolean))
    );
    return ["الكل", ...unique];
  }, [products]);

  const filteredProducts = useMemo(() => {
    let list =
      activeCategory === "الكل"
        ? products
        : products.filter((p) => cleanCategoryName(p.category) === activeCategory);
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (p) => (p.title || "").toLowerCase().includes(q) || (p.code || "").toLowerCase().includes(q)
      );
    }
    if (minPrice !== "") list = list.filter((p) => p.price >= Number(minPrice));
    if (maxPrice !== "") list = list.filter((p) => p.price <= Number(maxPrice));
    if (sortBy === "price-asc") list = [...list].sort((a, b) => a.price - b.price);
    else if (sortBy === "price-desc") list = [...list].sort((a, b) => b.price - a.price);
    return list;
  }, [activeCategory, products, searchQuery, sortBy, minPrice, maxPrice]);

  // المنتجات المميزة (لعرضها في قسم أفقي مميز)
  const featuredProducts = useMemo(() => {
    const explicit = products.filter((p) => p.is_featured || p.featured);
    if (explicit.length > 0) return explicit;
    const withDiscount = products.filter(
      (p) => (p.compare_at && Number(p.compare_at) > Number(p.price)) || (p.compareAt && Number(p.compareAt) > Number(p.price))
    );
    if (withDiscount.length > 0) return withDiscount.slice(0, 8);
    return products.slice(0, 6);
  }, [products]);

  const getVariantsForProduct = (productId) => variantsByProduct[productId] || [];

  const getSelectedVariant = (productId) => {
    const opts = getVariantsForProduct(productId);
    if (opts.length === 0) return null;
    const sel = selectedVariants[productId] || {};
    return opts.find(
      (v) => (v.size || "") === (sel.size || "") && (v.color || "") === (sel.color || "")
    ) || null;
  };

  const setSelectedVariant = (productId, field, value) => {
    setSelectedVariants((prev) => ({ ...prev, [productId]: { ...prev[productId], [field]: value } }));
  };

  const getEffectivePrice = (product, variant) =>
    variant && variant.price != null ? Number(variant.price) : Number(product.price);

  const getEffectiveStock = (product, variant) =>
    variant ? Number(variant.quantity) : Number(product.stock);

  const cartKey = (productId, variant) => (variant ? `${productId}::${variant.id}` : `${productId}`);

  const cartItems = useMemo(
    () =>
      Object.entries(cart)
        .map(([key, line]) => {
          const product = products.find((p) => String(p.id) === String(line.productId));
          const variant = line.variantId
            ? getVariantsForProduct(line.productId).find((v) => v.id === line.variantId)
            : null;
          return { key, product, variant, qty: line.qty };
        })
        .filter((line) => line.product && line.qty > 0),
    [cart, products, variantsByProduct]
  );

  const totalQty = cartItems.reduce((sum, l) => sum + l.qty, 0);
  const itemsSubtotal = cartItems.reduce(
    (sum, l) => sum + l.qty * getEffectivePrice(l.product, l.variant), 0
  );

  // ─── نظام الكوبونات وأكواد الخصم الترويجية ───
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; percent: number; coupon_id?: string } | null>(null);
  const [couponLoading, setCouponLoading] = useState(false);

  const discountAmount = useMemo(() => {
    if (!appliedCoupon) return 0;
    return Math.round((itemsSubtotal * appliedCoupon.percent) / 100);
  }, [itemsSubtotal, appliedCoupon]);

  // helper: device fingerprint مرتبط بالجهاز (UUID مخزّن في localStorage)
  const getDeviceFingerprint = (): string => {
    let fp = localStorage.getItem("_nova_dfp");
    if (!fp) {
      fp = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
      localStorage.setItem("_nova_dfp", fp);
    }
    return fp;
  };

  const handleApplyCoupon = async (inputCode: string): Promise<{ success: boolean; message?: string }> => {
    const code = (inputCode || "").trim().toUpperCase();
    if (!code) return { success: false, message: "يرجى إدخال كود الخصم" };
    setCouponLoading(true);
    try {
      const res = await fetch("/api/validate-coupon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          customer_phone: customerPhone.trim() || null,
          device_fingerprint: getDeviceFingerprint(),
          store_id: CURRENT_STORE_ID,
        }),
      });
      const data = await res.json();
      if (data.valid) {
        setAppliedCoupon({ code, percent: data.percent, coupon_id: data.coupon_id });
        return { success: true };
      }
      return { success: false, message: data.message || "كود الخصم غير صالح أو منتهي الصلاحية" };
    } catch (err) {
      return { success: false, message: "تعذر التحقق من الكوبون، يرجى المحاولة مرة أخرى" };
    } finally {
      setCouponLoading(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
  };

  const deliveryInfo = useMemo(
    () => getDeliveryInfoForCity(deliveryCity, settings?.city_rates),
    [deliveryCity, settings?.city_rates]
  );

  const deliveryCost = itemsSubtotal > 0 ? deliveryInfo.rate : 0;
  const totalPrice = Math.max(0, itemsSubtotal - discountAmount) + deliveryCost;

  const setQty = (key, qty, meta) => {
    setCart((c) => {
      const next = { ...c };
      if (qty <= 0) delete next[key];
      else next[key] = { ...(meta || next[key] || {}), qty };
      return next;
    });
  };

  const addToCart = (product) => {
    const opts = getVariantsForProduct(product.id);
    if (opts.length > 0) {
      const variant = getSelectedVariant(product.id);
      if (!variant) { alert("من فضلك اختر المقاس/اللون أولاً"); return; }
      const key = cartKey(product.id, variant);
      setQty(key, (cart[key]?.qty || 0) + 1, { productId: product.id, variantId: variant.id, size: variant.size, color: variant.color });
    } else {
      const key = cartKey(product.id, null);
      setQty(key, (cart[key]?.qty || 0) + 1, { productId: product.id, variantId: null, size: null, color: null });
    }
  };

  const addFashionToCart = (product, selectedSize, selectedColor) => {
    const opts = variantsByProduct[product.id] || [];
    let variant = opts.find((v) => (!selectedSize || v.size === selectedSize) && (!selectedColor || v.color === selectedColor));
    if (!variant && opts.length > 0) {
      variant = opts[0];
    }
    const key = cartKey(product.id, variant || null);
    setQty(key, (cart[key]?.qty || 0) + 1, {
      productId: product.id,
      variantId: variant ? variant.id : null,
      size: selectedSize || (variant ? variant.size : null),
      color: selectedColor || (variant ? variant.color : null),
    });
    setCartOpen(true);
  };

  const inc = (key) => {
    const line = cart[key];
    if (!line) return;
    const product = products.find((p) => p.id === line.productId);
    const variant = line.variantId ? getVariantsForProduct(line.productId).find((v) => v.id === line.variantId) : null;
    const stock = product ? getEffectiveStock(product, variant) : 0;
    if (line.qty >= stock) return;
    setQty(key, line.qty + 1, line);
  };

  const dec = (key) => {
    const line = cart[key];
    if (!line) return;
    setQty(key, line.qty - 1, line);
  };

  const handleShare = (product) => {
    const url = `${window.location.origin}${window.location.pathname}?product=${product.id}`;
    navigator.clipboard.writeText(url)
      .then(() => alert("تم نسخ رابط المنتج ✅"))
      .catch(() => alert("تعذر نسخ الرابط، حاول مرة أخرى"));
  };

  // ─── عداد Upsell التنازلي ───
  useEffect(() => {
    if (upsellProduct && upsellTimer > 0) {
      upsellTimerRef.current = setInterval(() => {
        setUpsellTimer((t) => {
          if (t <= 1) {
            clearInterval(upsellTimerRef.current!);
            setUpsellProduct(null);
            return 0;
          }
          return t - 1;
        });
      }, 1000);
    }
    return () => { if (upsellTimerRef.current) clearInterval(upsellTimerRef.current); };
  }, [upsellProduct]);

  const handleUpsellAdd = (product) => {
    const key = cartKey(product.id, null);
    setQty(key, 1, { productId: product.id, variantId: null, size: null, color: null });
    if (upsellCouponCode) {
      setAppliedCoupon({
        code: upsellCouponCode,
        percent: 35,
      });
    }
    setUpsellProduct(null);
    clearInterval(upsellTimerRef.current!);
    setCartOpen(true);
  };

  const saveOrder = async () => {
    if (!customerName.trim() || !customerPhone.trim() || !deliveryCity) {
      alert("من فضلك أكمل بياناتك (الاسم، الهاتف، واختيار المدينة) قبل إتمام الطلب");
      return false;
    }
    const formattedFullAddress = formatDeliveryAddress({ city: deliveryCity, area: deliveryArea, addressDetails: customerAddress.trim() });
    const items = cartItems.map((l) => ({
      product_id: l.product.id, variant_id: l.variant?.id || null,
      size: l.variant?.size || null, color: l.variant?.color || null,
      qty: l.qty, title: l.product.title, price: getEffectivePrice(l.product, l.variant),
    }));
    let insertedOrder = null;
    let verifiedTotal = 0;
    try {
      const result = await submitOrder({
        customerName, customerPhone, customerAddress, deliveryCity, deliveryArea,
        formattedFullAddress, items, paymentMethod: payment, shippingCost: deliveryCost,
        couponCode: appliedCoupon?.code, discountAmount,
        couponId: appliedCoupon?.coupon_id,
        deviceFingerprint: getDeviceFingerprint(),
      });
      insertedOrder = result.order;
      verifiedTotal = result.verifiedTotal;
    } catch (err) {
      console.error("❌ Order submission error:", err);
      alert(`⚠️ فشل إنشاء الطلب: ${err.message || "حدث خطأ غير متوقع"}`);
      return false;
    }
    if (payment === "ezone") {
      try {
        const payLink = await initiateEzonePayment({ orderId: insertedOrder.id, customerName, customerPhone, totalPrice: verifiedTotal });
        window.location.href = payLink;
        return true;
      } catch (e) {
        console.error("Ezone Pay error:", e);
        alert(`⚠️ خطأ في الدفع الإلكتروني: ${e.message}\nتم حفظ طلبك وسيتم التواصل معك.`);
        return true;
      }
    }
    // ─── Upsell ما بعد الشراء ───
    const orderedIds = new Set(cartItems.map((l) => l.product.id));
    const upsellCandidates = products.filter((p) => !orderedIds.has(p.id) && (p.stock > 0 || p.stock == null));
    if (upsellCandidates.length > 0) {
      const pick = upsellCandidates[Math.floor(Math.random() * upsellCandidates.length)];
      const rand4 = Math.random().toString(36).slice(2, 6).toUpperCase();
      const code = `VIP35-${rand4}`;
      setUpsellCouponCode(code);
      setUpsellProduct(pick);
      setUpsellTimer(15 * 60); // 15 دقيقة

      // حفظ الكوبون فوراً في قاعدة البيانات عبر API
      fetch("/api/create-coupon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          store_id: CURRENT_STORE_ID,
          code,
          percent: 35,
          max_uses: 1,
          created_for_phone: customerPhone.trim() || null,
          expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
        }),
      }).catch((e) => console.warn("Failed to create upsell coupon:", e));
    }
    setLastOrder(insertedOrder);
    setShowInvoicePrompt(true);
    setAppliedCoupon(null);
    setCart({});
    setSelectedVariants({});
    // نحتفظ ببيانات العميل (الاسم، الهاتف، العنوان) ليسهل عليه إتمام طلب عرض الـ Upsell بضغطة واحدة دون عناء إعادة الكتابة
    return true;
  };

  const sendOtp = () => {
    if (!lookupPhone.trim() || lookupPhone.trim().length < 9) {
      alert("يرجى إدخال رقم هاتف صحيح (9 أرقام على الأقل)");
      return;
    }
    const otp = String(Math.floor(1000 + Math.random() * 9000));
    const expiry = Date.now() + 5 * 60 * 1000;
    setOtpCode(otp); setOtpExpiry(expiry); setOtpSent(true);
    setOtpInput(""); setOtpVerified(false); setMyOrders([]); setMyOrdersSearched(false);
    const msg = encodeURIComponent(`طلب تتبع طلباتي\nرقم الهاتف: ${lookupPhone.trim()}\nرمز التحقق: ${otp}`);
    window.open(`https://wa.me/${settings?.whatsapp_number || ""}?text=${msg}`, "_blank");
  };

  const verifyOtpAndFetch = async () => {
    if (!otpInput.trim()) { alert("يرجى إدخال رمز التحقق المرسل"); return; }
    if (Date.now() > otpExpiry) {
      alert("انتهت صلاحية الرمز (5 دقائق). يرجى إرسال رمز جديد.");
      setOtpSent(false); setOtpCode(""); return;
    }
    if (otpInput.trim() !== otpCode) {
      alert("الرمز غير صحيح. تأكد من الرمز الظاهر في رسالتك على واتساب."); return;
    }
    setOtpVerified(true); setMyOrdersLoading(true); setMyOrdersSearched(true);
    const { data, error } = await supabase
      .from("orders").select("*")
      .eq("customer_phone", lookupPhone.trim())
      .order("created_at", { ascending: false });
    setMyOrders(!error && data ? data : []);
    setMyOrdersLoading(false);
  };

  const orderMessage = () => {
    const lines = [`طلب جديد من ${settings?.store_name || "NOVA SHOP"}`, ""];
    cartItems.forEach((l) => {
      const code = l.product.code || l.product.id;
      const variantLabel = l.variant ? ` (${[l.variant.size, l.variant.color].filter(Boolean).join(" / ")})` : "";
      const price = getEffectivePrice(l.product, l.variant);
      lines.push(`${l.product.title}${variantLabel} (${code}) × ${l.qty} — ${price * l.qty} د.ل`);
    });
    lines.push("", `مجموع المنتجات: ${itemsSubtotal} د.ل`);
    lines.push(`التوصيل لـ (${deliveryCity} - ${deliveryArea}): ${deliveryCost} د.ل`);
        if (appliedCoupon && discountAmount > 0) {
      lines.push(`🎁 كود الخصم المطبق: ${appliedCoupon.code} (خصم ${appliedCoupon.percent}% = -${discountAmount} د.ل)`);
    }
    lines.push(`الإجمالي النهائي: ${totalPrice} د.ل`);
    lines.push(`طريقة الدفع: ${payment === "cash" ? "كاش عند الاستلام" : payment === "bank" ? "تحويل بنكي" : "دفع إلكتروني Ezone"}`);
    if (customerAddress.trim()) lines.push(`العنوان بالتفصيل: ${customerAddress.trim()}`);
    if (payment === "bank") lines.push(`رقم الحساب: ${settings?.bank_account || ""}`);
    return encodeURIComponent(lines.join("\n"));
  };

  const waLink = `https://wa.me/${settings?.whatsapp_number || ""}?text=${orderMessage()}`;

  const copyAccount = async () => {
    try {
      await navigator.clipboard.writeText(settings?.bank_account || "");
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch (e) { /* noop */ }
  };

  const printCustomerInvoice = (order) => {
    if (!order) return;
    const itemsSubtotalCalc = (order.items || []).reduce((s, it) => s + (it.price * it.qty), 0);
    const shippingCost = order.shipping_cost != null ? Number(order.shipping_cost) : null;
    const discountAmt = Number(order.discount_amount || 0);
    const itemsRows = (order.items || []).map((it) => `
      <tr>
        <td>${it.title}${it.size || it.color ? ` (${[it.size, it.color].filter(Boolean).join(" / ")})` : ""}</td>
        <td style="text-align:center">${it.qty}</td>
        <td style="text-align:center">${it.price} \u062f.\u0644</td>
        <td style="text-align:center">${it.price * it.qty} \u062f.\u0644</td>
      </tr>`).join("");
    const invoiceWindow = window.open("", "_blank");
    invoiceWindow.document.write(`
      <!DOCTYPE html><html dir="rtl" lang="ar">
      <head><meta charset="UTF-8"/><title>\u0641\u0627\u062a\u0648\u0631\u0629 \u0637\u0644\u0628 #${order.id}</title>
      <style>
        body{font-family:Tajawal,Arial,sans-serif;padding:32px;color:#0B2027;}
        .header{border-bottom:2px solid #0E7C86;padding-bottom:16px;margin-bottom:24px;}
        .header h1{color:#0E7C86;margin:0;}
        .meta{font-size:13px;color:#5B7278;margin-top:4px;}
        table{width:100%;border-collapse:collapse;margin-top:16px;}
        th,td{padding:10px;border-bottom:1px solid #E3ECED;text-align:right;}
        th{background:#E7F3F3;color:#0A5A61;}
        .subtotal-row td{font-size:13px;color:#5B7278;}
        .discount-row td{color:#15803D;font-weight:700;}
        .total-row td{font-weight:bold;font-size:17px;border-top:2px solid #0E7C86;color:#0B2027;}
        .customer-box{margin-top:20px;padding:14px;background:#F3F7F8;border-radius:8px;font-size:13px;}
        .footer{margin-top:32px;text-align:center;font-size:12px;color:#5B7278;}
        @media print{button{display:none;}}
        .print-btn{margin-top:24px;padding:10px 20px;background:#0E7C86;color:#fff;border:none;border-radius:8px;cursor:pointer;font-size:14px;}
      </style></head>
      <body>
        <div class="header" style="display:flex;align-items:center;justify-content:space-between;gap:16px;">
          <div><h1>${settings?.store_name || "\u0627\u0644\u0645\u062a\u062c\u0631"}</h1>
          <div class="meta">\u0641\u0627\u062a\u0648\u0631\u0629 \u0631\u0642\u0645 INV-${order.id}<br/>
            ${new Date(order.created_at||Date.now()).toLocaleDateString("ar-LY",{year:"numeric",month:"long",day:"numeric"})}
            \u2014 ${new Date(order.created_at||Date.now()).toLocaleTimeString("ar-LY",{hour:"2-digit",minute:"2-digit"})}</div></div>
          ${settings?.logo_url?`<img src="${settings.logo_url}" alt="\u0634\u0639\u0627\u0631" style="width:64px;height:64px;object-fit:contain;"/>`:""}
        </div>
        <div class="customer-box">
          <div>\u0627\u0644\u0627\u0633\u0645: ${order.customer_name||"\u2014"}</div>
          <div>\u0627\u0644\u0647\u0627\u062a\u0641: ${order.customer_phone||"\u2014"}</div>
          <div>\u0627\u0644\u0639\u0646\u0648\u0627\u0646: ${order.customer_address||"\u2014"}</div>
          <div>\u0637\u0631\u064a\u0642\u0629 \u0627\u0644\u062f\u0641\u0639: ${order.payment_method||"\u2014"}</div>
        </div>
        <table>
          <thead><tr><th>\u0627\u0644\u0645\u0646\u062a\u062c</th><th>\u0627\u0644\u0643\u0645\u064a\u0629</th><th>\u0627\u0644\u0633\u0639\u0631</th><th>\u0627\u0644\u0625\u062c\u0645\u0627\u0644\u064a</th></tr></thead>
          <tbody>
            ${itemsRows}
            <tr class="subtotal-row"><td colspan="3">\u0645\u062c\u0645\u0648\u0639 \u0627\u0644\u0645\u0646\u062a\u062c\u0627\u062a</td><td>${itemsSubtotalCalc} \u062f.\u0644</td></tr>
            ${shippingCost != null ? `<tr class="subtotal-row"><td colspan="3">\u0631\u0633\u0648\u0645 \u0627\u0644\u062a\u0648\u0635\u064a\u0644</td><td>${shippingCost} \u062f.\u0644</td></tr>` : ""}
            ${discountAmt > 0 ? `<tr class="discount-row"><td colspan="3">\uD83C\uDF81 \u062e\u0635\u0645 \u0627\u0644\u0643\u0648\u0628\u0648\u0646${order.coupon_code ? ` (${order.coupon_code})` : ""}</td><td>-${discountAmt} \u062f.\u0644</td></tr>` : ""}
            <tr class="total-row"><td colspan="3">\u0627\u0644\u0625\u062c\u0645\u0627\u0644\u064a \u0627\u0644\u0646\u0647\u0627\u0626\u064a</td><td>${order.total_price} \u062f.\u0644</td></tr>
          </tbody>
        </table>
        <div class="footer">\u0634\u0643\u0631\u0627\u064b \u0644\u062a\u0633\u0648\u0642\u0643 \u0645\u0646 ${settings?.store_name||"\u0645\u062a\u062c\u0631\u0646\u0627"} \uD83D\uDE4F</div>
        <center><button class="print-btn" onclick="window.print()">\uD83D\uDDA8\uFE0F \u0637\u0628\u0627\u0639\u0629 / \u062d\u0641\u0638 PDF</button></center>
      </body></html>`);
    invoiceWindow.document.close();
  };

  const CartThumb = ({ product }) => {
    if (product.image) return <img src={product.image} alt={product.title} style={{ width:"100%", height:"100%", objectFit:"cover", borderRadius:"12px" }} />;
    const Icon = getCategoryIcon(product.category);
    return <Icon />;
  };

  const getProductImages = (product) => {
    if (product.images && product.images.length > 0) return product.images;
    if (product.image) return [product.image];
    return [];
  };

  const openGallery = (product) => {
    if (getProductImages(product).length === 0) return;
    setGalleryProduct(product); setGalleryIndex(0);
  };
  const closeGallery = () => { setGalleryProduct(null); setGalleryIndex(0); };
  const galleryImages = galleryProduct ? getProductImages(galleryProduct) : [];
  const nextGalleryImage = () => setGalleryIndex((i) => (i + 1) % galleryImages.length);
  const prevGalleryImage = () => setGalleryIndex((i) => (i - 1 + galleryImages.length) % galleryImages.length);

  /* ── صورة خلفية الهيرو:
     1. إذا أضاف التاجر hero_image في store_settings → تُستخدم
     2. وإلا → صورة Unsplash الافتراضية + أنيميشن الطرد
     ملاحظة: logo_url هو شعار المتجر ولا يُستخدم كخلفية ──  */
  const hasCustomHero = Boolean(settings?.hero_image && settings.hero_image.trim() !== "");
  const heroBackground = hasCustomHero
    ? `url("${settings!.hero_image}")`
    : `url('${DEFAULT_HERO_IMAGE}')`;

  return (
    <div dir="rtl" className="app">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Almarai:wght@400;700;800&family=Tajawal:wght@300;400;500;700&display=swap');

        :root{
          --bg:#F3F7F8; --surface:#FFFFFF; --ink:#0B2027; --muted:#5B7278;
          --teal:#0E7C86; --teal-dark:#0A5A61; --teal-light:#E7F3F3;
          --gold:#C89B3C; --success:#1C9963; --line:#E3ECED;
          --container: 480px;
          --radius-lg: 22px;
        }
        *{ box-sizing:border-box; }
        .app{ min-height:100vh; background:var(--bg); color:var(--ink); font-family:'Tajawal', sans-serif; padding-bottom: 96px; }
        img,svg{ display:block; }
        a{ text-decoration:none; color:inherit; }
        button{ font-family:inherit; cursor:pointer; border:none; background:none; }

        .container{ max-width: var(--container); margin: 0 auto; padding: 0 16px; }

        /* ---------- Header ---------- */
        .header{ position:sticky; top:0; z-index:40; background:rgba(243,247,248,0.9); backdrop-filter:blur(10px); border-bottom:1px solid var(--line); }
        .header-inner{ max-width:var(--container); margin:0 auto; padding:0 16px; height:64px; display:flex; align-items:center; justify-content:space-between; }
        .icon-btn{ width:40px; height:40px; border-radius:999px; display:flex; align-items:center; justify-content:center; background:var(--surface); border:1px solid var(--line); transition:transform .15s ease; position:relative; }
        .icon-btn:active{ transform:scale(.94); }
        .cart-badge{ position:absolute; top:-3px; left:-3px; background:var(--teal); color:#fff; font-size:10px; font-weight:800; min-width:18px; height:18px; border-radius:999px; display:flex; align-items:center; justify-content:center; padding:0 4px; border:2px solid #fff; }
        .logo{ font-family:'Almarai',sans-serif; font-weight:800; font-size:20px; color:var(--teal-dark); }
        .logo .accent{ color:var(--gold); }

        /* ---------- Drawers ---------- */
        .drawer-overlay{ position:fixed; inset:0; z-index:50; display:flex; justify-content:flex-end; }
        .drawer-backdrop{ position:absolute; inset:0; background:rgba(0,0,0,.4); }
        .drawer{ position:relative; width:min(92vw,420px); height:100dvh; max-height:100dvh; background:#fff; box-shadow:-8px 0 30px rgba(0,0,0,.15); padding:0; display:flex; flex-direction:column; animation:slideIn .22s ease; overflow:hidden; }
        @keyframes slideIn{ from{transform:translateX(100%);} to{transform:translateX(0);} }
        .drawer-head{ display:flex; align-items:center; justify-content:space-between; padding:16px 20px; border-bottom:1px solid var(--line); flex-shrink:0; background:#fff; z-index:2; }
        .drawer-title{ font-family:'Almarai',sans-serif; font-weight:800; font-size:17px; }
        .drawer-nav{ display:flex; flex-direction:column; gap:2px; padding:16px; flex:1; overflow-y:auto; -webkit-overflow-scrolling:touch; }
        .drawer-nav a{ padding:13px 12px; border-radius:12px; font-size:15px; font-weight:500; transition:background .15s; }
        .drawer-nav a:active{ background:var(--teal-light); }
        .drawer-foot{ margin-top:auto; padding:16px 20px; border-top:1px solid var(--line); flex-shrink:0; background:#fff; }
        .wa-link{ display:flex; align-items:center; gap:8px; padding:13px 12px; border-radius:12px; font-weight:700; color:var(--success); font-size:15px; }

        /* منطقة محتوى السلة القابلة للتمرير */
        .cart-body{ flex:1; min-height:0; overflow-y:auto; -webkit-overflow-scrolling:touch; overscroll-behavior:contain; padding:16px 20px; display:flex; flex-direction:column; gap:14px; }
        .cart-scroll{ display:flex; flex-direction:column; gap:10px; }
        .cart-empty{ flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px; text-align:center; color:var(--muted); padding:40px 16px; }
        .cart-empty svg{ width:34px; height:34px; opacity:.5; }
        .cart-empty span{ font-size:13px; }
        .cart-line{ display:flex; gap:10px; padding:10px; border-radius:16px; background:var(--teal-light); }
        .cart-thumb{ width:48px; height:48px; border-radius:12px; flex-shrink:0; background:var(--surface); display:flex; align-items:center; justify-content:center; overflow:hidden; }
        .cart-thumb svg{ width:20px; height:20px; color:var(--teal-dark); }
        .cart-info{ flex:1; min-width:0; }
        .cart-name{ font-size:13px; font-weight:700; }
        .cart-code{ font-size:10px; color:var(--muted); margin-top:1px; }
        .cart-line-bottom{ display:flex; align-items:center; justify-content:space-between; margin-top:6px; }
        .cart-price{ font-size:13px; font-weight:700; color:var(--teal-dark); }
        .cart-remove{ width:26px; height:26px; border-radius:999px; display:flex; align-items:center; justify-content:center; }
        .cart-remove svg{ width:13px; height:13px; color:var(--muted); }
        .qty-control{ display:flex; align-items:center; gap:10px; background:#fff; border-radius:999px; padding:4px 5px; }
        .qty-control.sm{ padding:3px 4px; gap:8px; }
        .qty-btn{ width:28px; height:28px; border-radius:999px; background:var(--bg); display:flex; align-items:center; justify-content:center; }
        .qty-btn:active{ transform:scale(.92); }
        .qty-btn svg{ width:13px; height:13px; }
        .qty-val{ width:16px; text-align:center; font-weight:700; font-size:13px; }
        .cart-total-row{ flex-shrink:0; padding:14px 20px 20px; border-top:1px solid var(--line); background:#fff; box-shadow:0 -6px 20px rgba(0,0,0,.04); z-index:2; }
        .total-line{ display:flex; align-items:center; justify-content:space-between; margin-bottom:14px; }
        .total-amount{ font-family:'Almarai',sans-serif; font-weight:800; font-size:20px; color:var(--teal-dark); }
        .cta-button{ width:100%; display:flex; align-items:center; justify-content:center; gap:8px; padding:15px; border-radius:18px; background:var(--teal); color:#fff; font-weight:800; font-size:15px; box-shadow:0 10px 24px rgba(14,124,134,.25); transition:transform .15s ease; }
        .cta-button:active{ transform:scale(.98); }
        .cta-button:disabled{ opacity:.5; }

        /* ---------- Hero: خلفية كاملة مثل البُعد الحديث ---------- */
        .hero {
          position: relative;
          min-height: 85vh;
          display: flex;
          flex-direction: column;
          justify-content: center;
          align-items: center;
          padding: 60px 16px;
          background-size: cover;
          background-position: center center;
          background-repeat: no-repeat;
          background-attachment: scroll;
          overflow: hidden;
        }

        /* طبقة التعتيم — افتراضية داكنة */
        .hero-overlay {
          position: absolute;
          inset: 0;
          background: linear-gradient(135deg, rgba(6,14,35,0.88) 0%, rgba(10,22,55,0.72) 50%, rgba(6,14,35,0.90) 100%);
          z-index: 1;
        }

        /* طبقة تعتيم أخف عند وجود صورة مخصصة — تُظهر الصورة بوضوح */
        .hero-overlay.hero-overlay--custom {
          background: linear-gradient(
            180deg,
            rgba(6,14,35,0.55) 0%,
            rgba(10,22,55,0.40) 40%,
            rgba(6,14,35,0.65) 100%
          );
        }

        /* ===== تصميم الهيرو المقسّم (صورة فوق + نصوص تحت) ===== */
        .hero-split {
          min-height: auto;
          padding: 0;
          background: none;
        }

        .hero-split-banner {
          position: relative;
          width: 100%;
          aspect-ratio: 16/7;
          overflow: hidden;
        }

        .hero-split-banner img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }

        .hero-split-content {
          position: relative;
          z-index: 2;
          width: 100%;
          max-width: 800px;
          margin: 0 auto;
          padding: 24px 16px 32px;
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          background: var(--bg);
        }

        .hero-split-content .h1-split {
          font-family: 'Almarai', sans-serif;
          color: var(--ink);
          font-size: clamp(1.6rem, 3.5vw, 2.4rem);
          font-weight: 900;
          line-height: 1.4;
          margin: 0 0 8px;
        }

        .hero-split-content .h1-sub-split {
          color: var(--muted);
          font-size: 14px;
          line-height: 1.6;
          max-width: 700px;
          margin: 0 auto 16px;
        }

        .hero-split-content .eyebrow {
          margin-bottom: 12px;
        }

        .hero-split-content .trust-row {
          display: flex;
          flex-direction: row;
          justify-content: center;
          flex-wrap: wrap;
          gap: 10px;
          margin-top: 8px;
          width: 100%;
        }

        .hero-split-content .trust-item {
          background: var(--surface);
          border: 1px solid var(--line);
          border-radius: 12px;
          padding: 8px 16px;
          display: flex;
          flex-direction: row;
          align-items: center;
          gap: 8px;
        }

        .hero-split-content .trust-item svg { color: var(--teal); }
        .hero-split-content .trust-item span { color: var(--ink); font-size: 12px; font-weight: 700; }

        @media (min-width: 640px) {
          .hero-split-banner { aspect-ratio: 16/6; }
        }

        @media (min-width: 1024px) {
          .hero-split-banner { aspect-ratio: 16/5; }
        }

        .hero .container {
          position: relative;
          z-index: 2;
          width: 100%;
          max-width: 800px;
          margin: 0 auto;
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
        }

        .hero-top {
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          width: 100%;
          gap: 10px;
        }

        .eyebrow{ font-size:12px; font-weight:700; padding:6px 14px; border-radius:999px; background:var(--teal-light); color:var(--teal-dark); }

        .hero .h1 {
          font-family: 'Almarai', sans-serif;
          color: #FFFFFF !important;
          font-size: clamp(1.8rem, 3.8vw, 2.8rem) !important;
          font-weight: 900 !important;
          line-height: 1.4;
          text-shadow: 0 4px 20px rgba(0,0,0,0.7);
          margin: 8px 0;
          max-width: 700px;
        }

        .hero .h1-sub {
          color: #E2E8F0 !important;
          font-size: 15px;
          line-height: 1.8;
          max-width: 600px;
          margin: 0 auto 16px auto;
          text-shadow: 0 2px 10px rgba(0,0,0,0.6);
        }

        .hero .trust-row {
          display: flex;
          flex-direction: row;
          justify-content: center;
          flex-wrap: wrap;
          gap: 10px;
          margin-top: 16px;
          width: 100%;
        }

        .hero .trust-item {
          background: rgba(255,255,255,0.12);
          backdrop-filter: blur(10px);
          border: 1px solid rgba(255,255,255,0.25);
          border-radius: 12px;
          padding: 8px 16px;
          display: flex;
          flex-direction: row;
          align-items: center;
          gap: 8px;
        }

        .hero .trust-item svg { color: #38BDF8; }
        .hero .trust-item span { color: #FFFFFF; font-size: 12px; font-weight: 700; }

        /* trust-row خارج الهيرو */
        .trust-row{ display:grid; grid-template-columns:repeat(3,1fr); gap:8px; margin-top:24px; }
        .trust-item{ display:flex; flex-direction:column; align-items:center; gap:6px; padding:14px 6px; border-radius:18px; background:var(--surface); border:1px solid var(--line); }
        .trust-item svg{ width:20px; height:20px; color:var(--teal); }
        .trust-item span{ font-size:11px; font-weight:500; color:var(--muted); text-align:center; line-height:1.3; }

        /* أنيميشن الطرد */
        .parcel-wrap{ position:relative; width:100%; max-width:260px; aspect-ratio:1/1; margin:20px auto 0; display:flex; align-items:center; justify-content:center; }
        .parcel-glow{ position:absolute; inset:24px; border-radius:32px; filter:blur(30px); opacity:.4; background:radial-gradient(circle at 50% 40%, var(--teal), transparent 70%); }
        .parcel-float{ position:relative; width:170px; height:190px; animation:floatY 4.5s ease-in-out infinite; }
        @keyframes floatY{ 0%,100%{transform:translateY(0);} 50%{transform:translateY(-6px);} }
        .parcel-chip{ position:absolute; width:64px; height:64px; border-radius:16px; display:flex; align-items:center; justify-content:center; box-shadow:0 12px 22px rgba(0,0,0,.16); }
        .parcel-chip svg{ width:24px; height:24px; color:#fff; }
        .chip-1{ right:-4px; top:6px; transform:rotate(-10deg); background:linear-gradient(135deg,#2a3f47,#0B2027); }
        .chip-2{ left:-8px; top:2px; transform:rotate(9deg); background:linear-gradient(135deg,var(--gold),#8a6a22); }
        .parcel-body{ position:absolute; inset:46px 8px 8px 8px; border-radius:18px; overflow:hidden; background:linear-gradient(160deg,#12333a,#0A1F24); box-shadow:0 20px 40px rgba(0,0,0,.28); border:1px solid rgba(255,255,255,.08); display:flex; align-items:center; justify-content:center; }
        .parcel-noise{ position:absolute; inset:0; opacity:.16; background-image:repeating-linear-gradient(115deg,rgba(255,255,255,.09) 0px,rgba(255,255,255,.09) 1px,transparent 1px,transparent 10px); }
        .parcel-scan-clip{ position:absolute; inset:0; overflow:hidden; }
        .scan-line{ position:absolute; inset-inline:0; height:32px; background:linear-gradient(180deg,transparent,rgba(45,212,191,.55),transparent); animation:scan 3.4s ease-in-out infinite; }
        @keyframes scan{ 0%{transform:translateY(-160%);opacity:0;} 12%{opacity:1;} 88%{opacity:1;} 100%{transform:translateY(240%);opacity:0;} }
        .parcel-mark{ position:relative; font-family:'Almarai',sans-serif; font-weight:800; font-size:13px; letter-spacing:3px; color:rgba(255,255,255,.35); }
        .badge-pulse{ position:absolute; top:-6px; right:-6px; width:40px; height:40px; border-radius:999px; background:var(--teal); display:flex; align-items:center; justify-content:center; box-shadow:0 6px 16px rgba(0,0,0,.2); animation:pulseRing 2.2s ease-out infinite; z-index:2; }
        @keyframes pulseRing{ 0%{box-shadow:0 0 0 0 rgba(14,124,134,.35);} 100%{box-shadow:0 0 0 14px rgba(14,124,134,0);} }
        .badge-pulse svg{ width:18px; height:18px; color:#fff; }

        /* ---------- Sections & Clear Dividers ---------- */
        .section{ padding: 0; margin: 0; }
        .section-box{
          background: var(--surface);
          border-top: 2px solid var(--line);
          border-bottom: 2px solid var(--line);
          border-left: none;
          border-right: none;
          border-radius: 0;
          padding: 22px 16px;
          box-shadow: 0 4px 18px rgba(11, 32, 39, 0.035);
          position: relative;
          width: 100%;
          margin-bottom: 12px;
        }
        /* على الشاشات الكبيرة نضيف padding جانبي مريح */
        @media (min-width: 640px){
          .section-box{ padding: 28px 32px; }
        }
        @media (min-width: 1024px){
          .section-box{ padding: 32px 64px; }
        }
        .section-head{
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 18px;
          padding-bottom: 12px;
          border-bottom: 1.5px solid var(--line);
          flex-wrap: wrap;
          gap: 8px;
        }
        .section-title{
          font-family: 'Almarai', sans-serif;
          font-weight: 800;
          font-size: 18px;
          margin: 0;
          color: var(--ink);
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .section-badge{
          font-size: 11px;
          font-weight: 700;
          padding: 4px 10px;
          border-radius: 999px;
          background: var(--teal-light);
          color: var(--teal-dark);
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }

        /* ---------- شريط التمرير الرمادي الأنيق للمنتجات المميزة ---------- */
        .featured-scroll{
          display: flex;
          gap: 16px;
          overflow-x: auto;
          scroll-snap-type: x mandatory;
          -webkit-overflow-scrolling: touch;
          padding: 8px 4px 16px;
          scrollbar-width: thin;
          scrollbar-color: #CBD5E1 #F1F5F9;
        }
        .featured-scroll::-webkit-scrollbar{
          height: 8px;
          display: block;
        }
        .featured-scroll::-webkit-scrollbar-track{
          background: #EEF2F6;
          border-radius: 999px;
        }
        .featured-scroll::-webkit-scrollbar-thumb{
          background: #CBD5E1;
          border-radius: 999px;
          transition: background .2s ease;
        }
        .featured-scroll::-webkit-scrollbar-thumb:hover{
          background: var(--teal);
        }
        .featured-card{
          flex: 0 0 215px;
          max-width: 230px;
          scroll-snap-align: start;
        }
        @media (min-width: 640px){
          .featured-card{
            flex: 0 0 235px;
            max-width: 250px;
          }
        }
        @media (min-width: 1024px){
          .featured-card{
            flex: 0 0 250px;
            max-width: 270px;
          }
        }

        /* ---------- شريط البحث والفلاتر المنظم ---------- */
        .search-filter-wrapper{
          display: flex;
          flex-direction: column;
          gap: 12px;
          margin-bottom: 18px;
          background: #F8FAFB;
          border: 1px solid var(--line);
          padding: 14px;
          border-radius: 16px;
        }
        .search-box{
          position: relative;
          width: 100%;
        }
        .search-icon-inside{
          position: absolute;
          right: 14px;
          top: 50%;
          transform: translateY(-50%);
          color: var(--muted);
          pointer-events: none;
          display: flex;
          align-items: center;
        }
        .search-input{
          width: 100%;
          padding: 11px 40px 11px 36px;
          border-radius: 12px;
          border: 1.5px solid var(--line);
          background: #fff;
          font-family: inherit;
          font-size: 13.5px;
          color: var(--ink);
          outline: none;
          box-sizing: border-box;
          transition: border-color .15s ease, box-shadow .15s ease;
        }
        .search-input:focus{
          border-color: var(--teal);
          box-shadow: 0 0 0 3px rgba(14,124,134,0.1);
        }
        .search-clear{
          position: absolute;
          left: 12px;
          top: 50%;
          transform: translateY(-50%);
          width: 22px;
          height: 22px;
          border-radius: 999px;
          background: #E2E8F0;
          color: var(--muted);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 14px;
          line-height: 1;
          cursor: pointer;
          border: none;
        }
        .filters-row{
          display: flex;
          gap: 10px;
          flex-wrap: wrap;
          align-items: center;
        }
        .sort-select{
          flex: 2 1 180px;
          padding: 10px 14px;
          border-radius: 12px;
          border: 1.5px solid var(--line);
          background: #fff;
          font-family: inherit;
          font-size: 13px;
          color: var(--ink);
          outline: none;
          cursor: pointer;
          transition: border-color .15s ease;
        }
        .sort-select:focus{
          border-color: var(--teal);
        }
        .price-input{
          flex: 1 1 110px;
          padding: 10px 14px;
          border-radius: 12px;
          border: 1.5px solid var(--line);
          background: #fff;
          font-family: inherit;
          font-size: 13px;
          color: var(--ink);
          outline: none;
          transition: border-color .15s ease;
        }
        .price-input:focus{
          border-color: var(--teal);
        }
        .filter-reset-btn{
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 10px 14px;
          border-radius: 12px;
          background: #FEE2E2;
          color: #DC2626;
          font-size: 12.5px;
          font-weight: 700;
          cursor: pointer;
          border: none;
          transition: background .15s;
        }
        .filter-reset-btn:hover{
          background: #FECACA;
        }

        @media (min-width: 768px){
          .search-filter-wrapper{
            flex-direction: row;
            align-items: center;
            gap: 16px;
          }
          .search-box{
            flex: 1 1 340px;
          }
          .filters-row{
            flex: 1 1 auto;
            justify-content: flex-end;
          }
        }
        .features-grid{ display:grid; grid-template-columns:repeat(2,1fr); gap:10px; }
        .feature-card{ padding:16px; border-radius:18px; background:var(--surface); border:1px solid var(--line); }
        .feature-icon{ width:36px; height:36px; border-radius:12px; background:var(--teal-light); display:flex; align-items:center; justify-content:center; margin-bottom:10px; }
        .feature-icon svg{ width:18px; height:18px; color:var(--teal-dark); }
        .feature-title{ font-size:13px; font-weight:700; margin-bottom:4px; }
        .feature-body{ font-size:12px; line-height:1.6; color:var(--muted); }

        /* ---------- Category tabs ---------- */
        .cat-tabs{ display:flex; gap:8px; overflow-x:auto; padding-bottom:4px; margin-bottom:16px; scrollbar-width:none; }
        .cat-tabs::-webkit-scrollbar{ display:none; }
        .cat-tab{ flex-shrink:0; padding:9px 18px; border-radius:999px; font-size:13px; font-weight:700; border:1px solid var(--line); background:var(--surface); color:var(--ink); transition:all .15s ease; }
        .cat-tab.active{ background:var(--teal); border-color:var(--teal); color:#fff; }

        /* ---------- Product grid ---------- */
        .product-grid{ display:grid; grid-template-columns:1fr 1fr; gap:12px; }
        .product-card{ border-radius:20px; background:var(--surface); border:1px solid var(--line); padding:14px; display:flex; flex-direction:column; }
        .product-thumb{ width:100%; aspect-ratio:1/1; border-radius:14px; background:var(--teal-light); display:flex; align-items:center; justify-content:center; margin-bottom:10px; position:relative; overflow:hidden; }
        .product-thumb svg{ width:30px; height:30px; color:var(--teal-dark); }
        .product-cat-pill{ position:absolute; top:8px; right:8px; font-size:9px; font-weight:700; padding:3px 8px; border-radius:999px; background:rgba(255,255,255,.85); color:var(--teal-dark); z-index:1; }
        .product-name{ font-size:13px; font-weight:700; line-height:1.4; min-height:36px; }
        .product-desc-sm{ font-size:11px; color:var(--muted); line-height:1.5; margin-top:3px; min-height:32px; }
        .product-price-row{ display:flex; align-items:baseline; gap:6px; margin-top:8px; }
        .product-price{ font-family:'Almarai',sans-serif; font-weight:800; font-size:16px; color:var(--teal-dark); }
        .product-compare{ font-size:11px; color:var(--muted); text-decoration:line-through; }
        .product-action{ margin-top:10px; }
        .add-btn{ width:100%; display:flex; align-items:center; justify-content:center; gap:6px; padding:10px; border-radius:12px; background:var(--teal-light); color:var(--teal-dark); font-size:12.5px; font-weight:700; transition:background .15s; }
        .add-btn:active{ transform:scale(.97); }
        .product-action .qty-control{ width:100%; justify-content:space-between; background:var(--teal-light); }

        /* ---------- Loading / empty states ---------- */
        .state-box{ text-align:center; padding:40px 16px; color:var(--muted); font-size:13px; }

        /* ---------- Payment ---------- */
        .field-block{ margin-top:16px; flex-shrink:0; }
        .field-label{ font-size:13px; font-weight:700; display:block; margin-bottom:8px; }
        .payment-grid{ display:grid; grid-template-columns:1fr 1fr; gap:8px; }
        .pay-btn{ display:flex; align-items:center; justify-content:center; gap:6px; padding:11px; border-radius:12px; font-size:12.5px; font-weight:700; background:transparent; border:1px solid var(--line); color:var(--ink); transition:all .15s ease; }
        .pay-btn svg{ width:14px; height:14px; }
        .pay-btn.active{ background:var(--teal); border-color:var(--teal); color:#fff; }
        .bank-box{ margin-top:10px; display:flex; align-items:center; justify-content:space-between; gap:8px; padding:11px; border-radius:12px; background:var(--teal-light); }
        .bank-number{ font-size:11px; font-family:monospace; letter-spacing:.5px; color:var(--teal-dark); direction:ltr; }
        .copy-btn{ width:30px; height:30px; border-radius:999px; background:#fff; box-shadow:0 1px 3px rgba(0,0,0,.12); display:flex; align-items:center; justify-content:center; flex-shrink:0; }
        .copy-btn svg{ width:13px; height:13px; }
        .copy-btn .ok{ color:var(--success); }

        /* ---------- FAQ ---------- */
        .faq-list{ display:flex; flex-direction:column; gap:8px; }
        .faq-item{ border-radius:16px; background:var(--surface); border:1px solid var(--line); overflow:hidden; }
        .faq-question{ width:100%; display:flex; align-items:center; justify-content:space-between; gap:12px; padding:15px; text-align:right; }
        .faq-question span{ font-size:14px; font-weight:700; }
        .faq-question svg{ width:16px; height:16px; flex-shrink:0; }
        .faq-answer{ padding:0 15px 15px; font-size:13px; line-height:1.7; color:var(--muted); }

        /* ---------- Footer ---------- */
        .footer{ text-align:center; padding:36px 16px; }
        .footer-name{ font-family:'Almarai',sans-serif; font-weight:800; font-size:17px; color:var(--teal-dark); }
        .footer-tag{ font-size:12px; color:var(--muted); margin-top:4px; }
        .footer-wa{ display:inline-flex; align-items:center; gap:8px; margin-top:14px; font-size:14px; font-weight:700; color:var(--success); }
        .footer-wa svg{ width:16px; height:16px; }

        /* ---------- Sticky bar ---------- */
        .sticky-bar{ position:fixed; bottom:0; inset-inline:0; z-index:30; }
        .sticky-bar-inner{ max-width:var(--container); margin:0 auto; padding:8px 16px 16px; }
        .sticky-card{ display:flex; align-items:center; gap:12px; padding:10px; border-radius:18px; background:var(--surface); border:1px solid var(--line); box-shadow:0 -6px 24px rgba(0,0,0,.08); }
        .sticky-total-label{ font-size:10px; color:var(--muted); }
        .sticky-total-amount{ font-family:'Almarai',sans-serif; font-weight:800; color:var(--teal-dark); }
        .sticky-cta{ flex:1; display:flex; align-items:center; justify-content:center; gap:8px; padding:13px; border-radius:14px; background:var(--teal); color:#fff; font-weight:700; }
        .sticky-cta svg{ width:18px; height:18px; }

        /* ---------- Gallery modal ---------- */
        .gallery-overlay{ position:fixed; inset:0; z-index:60; display:flex; align-items:center; justify-content:center; padding:16px; }
        .gallery-backdrop{ position:absolute; inset:0; background:rgba(0,0,0,.7); }
        .gallery-box{ position:relative; width:100%; max-width:420px; background:#fff; border-radius:20px; overflow:hidden; display:flex; flex-direction:column; }
        .gallery-close{ position:absolute; top:10px; left:10px; z-index:2; width:34px; height:34px; border-radius:999px; background:rgba(255,255,255,.9); display:flex; align-items:center; justify-content:center; }
        .gallery-main{ position:relative; width:100%; aspect-ratio:1/1; background:var(--teal-light); display:flex; align-items:center; justify-content:center; overflow:hidden; }
        .gallery-main img{ width:100%; height:100%; object-fit:cover; }
        .gallery-nav{ position:absolute; top:50%; transform:translateY(-50%); width:36px; height:36px; border-radius:999px; background:rgba(255,255,255,.9); display:flex; align-items:center; justify-content:center; box-shadow:0 2px 8px rgba(0,0,0,.15); }
        .gallery-nav.prev{ right:10px; }
        .gallery-nav.next{ left:10px; }
        .gallery-thumbs{ display:flex; gap:8px; padding:12px; overflow-x:auto; }
        .gallery-thumb{ flex-shrink:0; width:56px; height:56px; border-radius:10px; overflow:hidden; border:2px solid transparent; opacity:.6; }
        .gallery-thumb.active{ border-color:var(--teal); opacity:1; }
        .gallery-thumb img{ width:100%; height:100%; object-fit:cover; display:block; }

        /* =====================================================
          التابلت — من 640px
        ===================================================== */
        @media (min-width: 640px){
          :root{ --container: 720px; }
          .parcel-wrap{ max-width:300px; }
          .features-grid{ grid-template-columns:repeat(2,1fr); gap:14px; }
          .product-grid{ grid-template-columns:repeat(3,1fr); }
        }

        /* =====================================================
          اللابتوب / الشاشات الكبيرة — من 1024px
        ===================================================== */
        @media (min-width: 1024px){
          :root{ --container: 1120px; }
          .app{ padding-bottom:40px; }
          .hero .container{ display:flex; flex-direction:column; align-items:center; text-align:center; }
          .hero-top{ align-items:center; text-align:center; }
          .parcel-wrap{ margin:0; max-width:360px; }
          .features-grid{ grid-template-columns:repeat(4,1fr); gap:16px; }
          .feature-card{ padding:20px; }
          .product-grid{ grid-template-columns:repeat(4,1fr); gap:18px; }
          .faq-list{ max-width:760px; }
          .sticky-bar{ display:none; }
        }
      `}</style>

      {/* ===== Header ===== */}
      <header className="header">
        <div className="header-inner">
          <div style={{ display:"flex", alignItems:"center", gap:"8px" }}>
            <button onClick={() => setMenuOpen(true)} className="icon-btn" aria-label="القائمة" title="القائمة">
              <Menu size={19} />
            </button>
            <button onClick={() => setMyOrdersOpen(true)} className="icon-btn" aria-label="طلباتي" title="طلباتي">
              <Package size={19} />
            </button>
          </div>
          <a href="#home" className="logo">
            {(settings?.store_name || "NOVA SHOP").split(" ")[0]}{" "}
            <span className="accent">{(settings?.store_name || "NOVA SHOP").split(" ").slice(1).join(" ")}</span>
          </a>
          <button onClick={() => setCartOpen(true)} className="icon-btn" aria-label="السلة" title="السلة">
            <ShoppingCart size={19} />
            {totalQty > 0 && <span className="cart-badge">{totalQty}</span>}
          </button>
        </div>
      </header>

      {/* ===== Sidebar drawer ===== */}
      {menuOpen && (
        <div className="drawer-overlay">
          <div className="drawer-backdrop" onClick={() => setMenuOpen(false)} />
          <div className="drawer">
            <div className="drawer-head">
              <span className="drawer-title">القائمة</span>
              <button onClick={() => setMenuOpen(false)} className="icon-btn"><X size={16} /></button>
            </div>
            <nav className="drawer-nav">
              {MENU_ITEMS.map((item) => (
                <a key={item.href} href={item.href} onClick={() => setMenuOpen(false)}>{item.label}</a>
              ))}
            </nav>
            <div className="drawer-foot">
              <a href={`https://wa.me/${settings?.whatsapp_number || ""}`} target="_blank" rel="noreferrer" className="wa-link">
                <MessageCircle size={18} /> تواصل عبر واتساب
              </a>
            </div>
          </div>
        </div>
      )}

      {/* ===== My Orders drawer ===== */}
      <OrderTrackingModal
        isOpen={myOrdersOpen}
        onClose={() => setMyOrdersOpen(false)}
        orderTab={orderTab}
        setOrderTab={setOrderTab}
        localOrders={localOrders}
        lookupPhone={lookupPhone}
        setLookupPhone={setLookupPhone}
        otpSent={otpSent}
        setOtpSent={setOtpSent}
        otpCode={otpCode}
        setOtpCode={setOtpCode}
        otpInput={otpInput}
        setOtpInput={setOtpInput}
        otpVerified={otpVerified}
        setOtpVerified={setOtpVerified}
        myOrders={myOrders}
        setMyOrders={setMyOrders}
        myOrdersLoading={myOrdersLoading}
        myOrdersSearched={myOrdersSearched}
        setMyOrdersSearched={setMyOrdersSearched}
        onSendOtp={sendOtp}
        onVerifyOtp={verifyOtpAndFetch}
        onViewInvoice={(order) => setInvoiceOrder(order)}
      />

      {/* ===== Invoice modal ===== */}
      <InvoiceModal
        order={invoiceOrder}
        onClose={() => setInvoiceOrder(null)}
        storeName={settings?.store_name || "NOVA SHOP"}
        onPrint={printCustomerInvoice}
      />

      {/* ===== Cart drawer ===== */}
      <CartDrawer
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        cartItems={cartItems}
        totalQty={totalQty}
        itemsSubtotal={itemsSubtotal}
        deliveryCost={deliveryCost}
        totalPrice={totalPrice}
        deliveryInfo={deliveryInfo}
        customerName={customerName}
        setCustomerName={setCustomerName}
        customerPhone={customerPhone}
        setCustomerPhone={setCustomerPhone}
        deliveryCity={deliveryCity}
        setDeliveryCity={setDeliveryCity}
        deliveryArea={deliveryArea}
        setDeliveryArea={setDeliveryArea}
        customerAddress={customerAddress}
        setCustomerAddress={setCustomerAddress}
        payment={payment}
        setPayment={setPayment}
        settings={settings}
        copied={copied}
        onCopyAccount={copyAccount}
        onInc={inc}
        onDec={dec}
        onRemoveItem={(key) => setQty(key, 0)}
        getEffectivePrice={getEffectivePrice}
        appliedCoupon={appliedCoupon}
        discountAmount={discountAmount}
        onApplyCoupon={handleApplyCoupon}
        onRemoveCoupon={handleRemoveCoupon}
        couponLoading={couponLoading}
        onCheckout={async () => {
          const ok = await saveOrder();
          if (ok && payment !== "ezone") window.open(waLink, "_blank", "noopener,noreferrer");
        }}
        cartThumb={CartThumb}
      />

      {/* ===== Hero ===== */}
      {hasCustomHero ? (
        /* ── تصميم مقسّم: صورة بانر فوق + نصوص تحت ── */
        <section id="home" className="hero-split">
          <div className="hero-split-banner">
            <img src={settings!.hero_image} alt={settings?.store_name || "بانر المتجر"} />
          </div>
          <div className="hero-split-content">
            <div style={{ display:"flex", alignItems:"center", gap:6, flexWrap:"wrap", justifyContent:"center" }}>
              <span className="eyebrow">
                📍 {settings?.store_city ? `${settings.store_city} — ${settings.store_area || ""}` : "توصيل لكل مدن ليبيا"} 🇱🇾
              </span>
              {settings?.store_map_link && (
                <a
                  href={settings.store_map_link}
                  target="_blank"
                  rel="noreferrer"
                  className="eyebrow"
                  style={{ background:"#E0F2FE", color:"#0369A1", display:"inline-flex", alignItems:"center", gap:4, textDecoration:"underline", cursor:"pointer" }}
                >
                  🗺️ موقعنا على الخريطة ↗
                </a>
              )}
            </div>

            {settings?.store_name && (
              <h1 className="h1-split">{settings.store_name}</h1>
            )}

            {(settings?.store_description || settings?.description) && (
              <p className="h1-sub-split">
                {settings.store_description || settings.description}
              </p>
            )}

            <div className="trust-row">
              {[
                { icon: Truck, label: "شحن لكل المدن" },
                { icon: ShieldCheck, label: "فحص قبل الدفع" },
                { icon: MessageCircle, label: "دعم واتساب" },
              ].map(({ icon: Icon, label }) => (
                <div key={label} className="trust-item">
                  <Icon size={18} />
                  <span>{label}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : (
        /* ── تصميم افتراضي: خلفية داكنة + أنيميشن ── */
        <section
          id="home"
          className="hero"
          style={{ backgroundImage: heroBackground }}
        >
          <div className="hero-overlay" />

          <div className="container">
            <div className="hero-top">
              <div style={{ display:"flex", alignItems:"center", gap:6, flexWrap:"wrap", justifyContent:"center" }}>
                <span className="eyebrow">
                  📍 {settings?.store_city ? `${settings.store_city} — ${settings.store_area || ""}` : "توصيل لكل مدن ليبيا"} 🇱🇾
                </span>
                {settings?.store_map_link && (
                  <a
                    href={settings.store_map_link}
                    target="_blank"
                    rel="noreferrer"
                    className="eyebrow"
                    style={{ background:"#E0F2FE", color:"#0369A1", display:"inline-flex", alignItems:"center", gap:4, textDecoration:"underline", cursor:"pointer" }}
                  >
                    🗺️ موقعنا على الخريطة ↗
                  </a>
                )}
              </div>

              {settings?.store_name && (
                <h1 className="h1">{settings.store_name}</h1>
              )}

              {(settings?.store_description || settings?.description) && (
                <p className="h1-sub" style={{ whiteSpace:"pre-line", maxWidth:"560px", margin:"0 auto 12px", lineHeight:1.8 }}>
                  {settings.store_description || settings.description}
                </p>
              )}

              <div className="trust-row">
                {[
                  { icon: Truck, label: "شحن لكل المدن" },
                  { icon: ShieldCheck, label: "فحص قبل الدفع" },
                  { icon: MessageCircle, label: "دعم واتساب" },
                ].map(({ icon: Icon, label }) => (
                  <div key={label} className="trust-item">
                    <Icon size={18} />
                    <span>{label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* أنيميشن الطرد — يظهر فقط بدون صورة مخصصة */}
            <div className="parcel-wrap">
              <div className="parcel-glow" />
              <div className="parcel-float">
                <div className="parcel-chip chip-1"><Headphones /></div>
                <div className="parcel-chip chip-2"><Lightbulb /></div>
                <div className="parcel-body">
                  <div className="parcel-noise" />
                  <div className="parcel-scan-clip"><div className="scan-line" /></div>
                  <span className="parcel-mark">NOVA</span>
                  <div className="badge-pulse"><ShoppingBag size={18} /></div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ===== Fashion Experience Showcase Bar (VARDE & LEDGE) ===== */}
      {Boolean(settings?.fashion_experience_enabled) && (
        <section className="bg-gradient-to-r from-neutral-900 via-neutral-950 to-neutral-900 border-y border-amber-500/30 py-6 px-4 text-white relative overflow-hidden my-4 shadow-xl">
          <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6 relative z-10">
            <div className="flex items-center gap-4 text-center md:text-right">
              <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center shadow-lg shadow-amber-500/10">
                <Sparkles className="w-7 h-7 text-amber-300 animate-pulse" />
              </div>
              <div>
                <div className="flex items-center justify-center md:justify-start gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-amber-400 text-black">
                    VEXO ATELIER &bull; حصرياً
                  </span>
                  <span className="text-xs text-neutral-400">تجربة تسوق تفاعلية ثلاثية الأبعاد</span>
                </div>
                <h2 className="text-lg md:text-xl font-bold mt-1 text-white">
                  غرفة القياس المعمارية &amp; منصة السنيكرز المضيئة
                </h2>
                <p className="text-xs text-neutral-400 mt-0.5">
                  بدّل الملابس فورياً على الموديل المعماري، وتصفح الأحذية من 3 زوايا حقيقية قبل الطلب
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 w-full md:w-auto justify-center">
              <button
                type="button"
                onClick={() => setIsVardeOpen(true)}
                className="px-5 py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black font-bold text-xs uppercase tracking-wider flex items-center gap-2 shadow-xl shadow-amber-500/20 hover:scale-105 transition cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>غرفة القياس (VARDE)</span>
              </button>
              <button
                type="button"
                onClick={() => setIsLedgeOpen(true)}
                className="px-5 py-3 rounded-2xl bg-neutral-800 hover:bg-neutral-700 border border-neutral-600 hover:border-amber-400/60 text-white font-bold text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg hover:scale-105 transition cursor-pointer"
              >
                <Layers className="w-4 h-4 text-amber-400" />
                <span>منصة السنيكرز (LEDGE)</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ===== Featured Products (قسم أفقي للمنتجات المميزة) ===== */}
      {!loading && featuredProducts.length > 0 && (
        <section id="featured" className="section">
          <div className="section-box">
            <div className="section-head">
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <h2 className="section-title">منتجات مميزة</h2>
                <span className="section-badge">مختاراتنا الأكثر طلباً</span>
              </div>
            </div>
            <div className="featured-scroll">
              {featuredProducts.map((product) => {
                const variantOptions = getVariantsForProduct(product.id);
                const selectedVariant = variantOptions.length > 0 ? getSelectedVariant(product.id) : null;
                const key = cartKey(product.id, selectedVariant);
                return (
                  <div key={`feat-${product.id}`} className="featured-card">
                    <ProductCard
                      product={product}
                      variantOptions={variantOptions}
                      selectedVariant={selectedVariant}
                      selectedVariants={selectedVariants}
                      onSelectVariant={setSelectedVariant}
                      effectivePrice={getEffectivePrice(product, selectedVariant)}
                      effectiveStock={variantOptions.length > 0 ? (selectedVariant ? getEffectiveStock(product, selectedVariant) : 0) : product.stock}
                      qty={cart[key]?.qty || 0}
                      onAddToCart={addToCart}
                      onInc={inc}
                      onDec={dec}
                      cartKeyStr={key}
                      onOpenGallery={openGallery}
                      onShare={handleShare}
                      productImages={getProductImages(product)}
                      categoryIcon={getCategoryIcon(product.category)}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ===== Products ===== */}
      <section id="products" className="section">
        <div className="section-box">
            <div className="section-head">
              <h2 className="section-title">
                <LayoutGrid size={20} color="var(--teal)" /> كل المنتجات
              </h2>
              <span className="section-badge">
                {filteredProducts.length} منتج
              </span>
            </div>

            {loading ? (
              <div className="state-box">جاري تحميل المنتجات...</div>
            ) : loadError ? (
              <div className="state-box">تعذّر تحميل المنتجات: {loadError}</div>
            ) : products.length === 0 ? (
              <div className="state-box">لا توجد منتجات حالياً</div>
            ) : (
              <>
                <div className="search-filter-wrapper">
                  <div className="search-box">
                    <span className="search-icon-inside"><Search size={14} /></span>
                    <input
                      type="text"
                      className="search-input"
                      placeholder="بحث عن منتج..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    {searchQuery && (
                      <button className="search-clear" onClick={() => setSearchQuery("")}>×</button>
                    )}
                  </div>
                  <div className="filters-row">
                    <select className="sort-select" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                      <option value="default">الترتيب الافتراضي</option>
                      <option value="price-asc">السعر: الأقل أولاً</option>
                      <option value="price-desc">السعر: الأعلى أولاً</option>
                    </select>
                    <input type="number" className="price-input" placeholder="من (د.ل)" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} />
                    <input type="number" className="price-input" placeholder="إلى (د.ل)" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} />
                  </div>
                  {(searchQuery || minPrice || maxPrice || sortBy !== "default") && (
                    <button className="filter-reset-btn" onClick={() => { setSearchQuery(""); setMinPrice(""); setMaxPrice(""); setSortBy("default"); }}>
                      <RotateCcw size={12} /> إعادة ضبط
                    </button>
                  )}
                </div>

                <div className="cat-tabs">
                  {CATEGORIES.map((cat) => (
                    <button key={cat} onClick={() => setActiveCategory(cat)} className={`cat-tab ${activeCategory === cat ? "active" : ""}`}>
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="product-grid">
                  {filteredProducts.map((product) => {
                    const variantOptions = getVariantsForProduct(product.id);
                    const selectedVariant = variantOptions.length > 0 ? getSelectedVariant(product.id) : null;
                    const key = cartKey(product.id, selectedVariant);
                    return (
                      <ProductCard
                        key={product.id}
                        product={product}
                        variantOptions={variantOptions}
                        selectedVariant={selectedVariant}
                        selectedVariants={selectedVariants}
                        onSelectVariant={setSelectedVariant}
                        effectivePrice={getEffectivePrice(product, selectedVariant)}
                        effectiveStock={variantOptions.length > 0 ? (selectedVariant ? getEffectiveStock(product, selectedVariant) : 0) : product.stock}
                        qty={cart[key]?.qty || 0}
                        onAddToCart={addToCart}
                        onInc={inc}
                        onDec={dec}
                        cartKeyStr={key}
                        onOpenGallery={openGallery}
                        onShare={handleShare}
                        productImages={getProductImages(product)}
                        categoryIcon={getCategoryIcon(product.category)}
                      />
                    );
                  })}
                </div>
              </>
            )}
          </div>
      </section>

      {/* ===== Why ===== */}
      <section id="why" className="section">
        <div className="section-box">
          <div className="section-head">
              <h2 className="section-title">
                <ShieldCheck size={20} color="var(--teal)" /> لماذا تتسوق من {settings?.store_name || "متجرنا"}
              </h2>
              <span className="section-badge">
                تسوق آمن 🇱🇾
              </span>
            </div>
            <div className="features-grid">
              {FEATURES.map(({ icon: Icon, title, body }) => (
                <div key={title} className="feature-card">
                  <div className="feature-icon"><Icon /></div>
                  <p className="feature-title">{title}</p>
                  <p className="feature-body">{body}</p>
                </div>
              ))}
            </div>
          </div>
      </section>

      {/* ===== FAQ ===== */}
      <section id="faq" className="section">
        <div className="section-box">
            <div className="section-head">
              <h2 className="section-title">
                <MessageCircle size={20} color="var(--teal)" /> الأسئلة الشائعة
              </h2>
              <span className="section-badge">
                إجابات سريعة
              </span>
            </div>
            <div className="faq-list">
              {FAQ.map((item, i) => (
                <div key={item.q} className="faq-item">
                  <button className="faq-question" onClick={() => setOpenFaq(openFaq === i ? -1 : i)}>
                    <span>{item.q}</span>
                    {openFaq === i ? <ChevronLeft /> : <ChevronRight style={{ transform:"rotate(180deg)" }} />}
                  </button>
                  {openFaq === i && <p className="faq-answer">{item.a}</p>}
                </div>
              ))}
            </div>
          </div>
      </section>

      {/* ===== Footer ===== */}
      <footer id="contact" className="footer">
        <p className="footer-name">VELTRIX SHOP</p>
        <p className="footer-tag">مدعوم من فيلتريكس شوب — حلول متاجر إلكترونية احترافية</p>
        <a href="https://wa.me/218931739453" target="_blank" rel="noreferrer" className="footer-wa">
          <MessageCircle /> تواصل معنا
        </a>
      </footer>

      {/* ===== Sticky bar ===== */}
      <div className="sticky-bar">
        <div className="sticky-bar-inner">
          <div className="sticky-card">
            <div style={{ padding:"0 4px" }}>
              <p className="sticky-total-label">{totalQty > 0 ? "الإجمالي" : "تصفّح المنتجات"}</p>
              <p className="sticky-total-amount">{totalQty > 0 ? `${totalPrice} د.ل` : `${products.length} منتج`}</p>
            </div>
            {totalQty > 0 ? (
              <button className="sticky-cta" onClick={async () => {
                const ok = await saveOrder();
                if (ok && payment !== "ezone") window.open(waLink, "_blank", "noopener,noreferrer");
              }}>
                {payment === "ezone" ? <><Wallet size={18} /> ادفع الآن</> : <><MessageCircle /> اطلب الآن</>}
              </button>
            ) : (
              <a href="#products" className="sticky-cta"><LayoutGrid /> تسوّق الآن</a>
            )}
          </div>
        </div>
      </div>

      {/* ===== Gallery modal ===== */}
      {galleryProduct && (
        <div className="gallery-overlay">
          <div className="gallery-backdrop" onClick={closeGallery} />
          <div className="gallery-box">
            <button className="gallery-close" onClick={closeGallery} aria-label="إغلاق"><X size={16} /></button>
            <div className="gallery-main">
              <img src={galleryImages[galleryIndex]} alt={galleryProduct.title} />
              {galleryImages.length > 1 && (
                <>
                  <button className="gallery-nav prev" onClick={prevGalleryImage} aria-label="السابق"><ChevronRight /></button>
                  <button className="gallery-nav next" onClick={nextGalleryImage} aria-label="التالي"><ChevronLeft /></button>
                </>
              )}
            </div>
            {galleryImages.length > 1 && (
              <div className="gallery-thumbs">
                {galleryImages.map((img, i) => (
                  <button key={i} className={`gallery-thumb ${i === galleryIndex ? "active" : ""}`} onClick={() => setGalleryIndex(i)}>
                    <img src={img} alt={`صورة ${i + 1}`} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===== Post-order invoice prompt ===== */}
      {showInvoicePrompt && lastOrder && (
        <div className="gallery-overlay">
          <div className="gallery-backdrop" onClick={() => setShowInvoicePrompt(false)} />
          <div className="gallery-box" style={{ padding:"28px 20px", textAlign:"center" }}>
            <ShieldCheck size={40} style={{ color:"var(--success)", margin:"0 auto 12px" }} />
            <h3 style={{ marginBottom:8 }}>تم إرسال طلبك بنجاح ✅</h3>
            <p style={{ fontSize:13, color:"var(--muted)", marginBottom:20 }}>يمكنك تحميل أو طباعة فاتورتك كإثبات شراء</p>
            <button className="cta-button" style={{ marginBottom:10 }} onClick={() => printCustomerInvoice(lastOrder)}>
              🧾 عرض / طباعة الفاتورة
            </button>
            <button
              style={{ width:"100%", padding:"12px", borderRadius:14, background:"var(--teal-light)", color:"var(--teal-dark)", fontWeight:700, border:"none", cursor:"pointer", fontFamily:"inherit" }}
              onClick={() => setShowInvoicePrompt(false)}
            >
              إغلاق
            </button>
          </div>
        </div>
      )}

      {/* ===== عرض Upsell ما بعد الشراء ===== */}
      {upsellProduct && (
        <div className="gallery-overlay" style={{ zIndex: 9999 }}>
          <div className="gallery-backdrop" onClick={() => { setUpsellProduct(null); clearInterval(upsellTimerRef.current!); }} />
          <div className="gallery-box" style={{ padding:"24px 20px", maxWidth:"340px" }}>
            <div style={{ background:"#FEF9C3", borderRadius:10, padding:"8px 12px", fontSize:12, fontWeight:700, color:"#92400E", marginBottom:14, display:"flex", justifyContent:"space-between", alignItems:"center" }}>
              <span>⏳ العرض ينتهي خلال:</span>
              <span style={{ fontFamily:"monospace", fontSize:14 }}>
                {String(Math.floor(upsellTimer / 60)).padStart(2,"0")}:{String(upsellTimer % 60).padStart(2,"0")}
              </span>
            </div>
            <div style={{ textAlign:"center", marginBottom:14 }}>
              <Sparkles size={28} style={{ color:"var(--teal)", margin:"0 auto 8px" }} />
              <h3 style={{ fontSize:15, marginBottom:4, color:"var(--teal-dark)" }}>عرض خاص لك بعد شرائك! 🎁</h3>
              <p style={{ fontSize:12, color:"var(--muted)" }}>أضف هذا المنتج لطلبك القادم بخصم {upsellDiscountPercent}% تصفية حصرية بدون رسوم شحن إضافية</p>
            </div>
            {upsellProduct.image && (
              <img src={upsellProduct.image} alt={upsellProduct.title} style={{ width:"100%", height:140, objectFit:"cover", borderRadius:10, marginBottom:10 }} />
            )}
            <div style={{ fontWeight:800, fontSize:14, color:"var(--ink)", marginBottom:4 }}>{upsellProduct.title}</div>
            <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:14 }}>
              <span style={{ fontSize:16, fontWeight:800, color:"var(--teal)" }}>{Math.round(Number(upsellProduct.price) * (1 - upsellDiscountPercent / 100))} د.ل</span>
              <span style={{ fontSize:12, color:"var(--muted)", textDecoration:"line-through" }}>{upsellProduct.price} د.ل</span>
              <span style={{ fontSize:11, background:"#DCFCE7", color:"#15803D", padding:"2px 8px", borderRadius:6, fontWeight:700 }}>خصم {upsellDiscountPercent}%</span>
            </div>

            {/* كود الخصم الحصري مع زر النسخ */}
            {upsellCouponCode && (
              <div style={{ background: "#F0FDF4", border: "1.5px dashed #16A34A", borderRadius: 10, padding: "10px 12px", marginBottom: 14, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <div style={{ fontSize: 11, color: "#166534", fontWeight: 700 }}>كود خصمك المخصص:</div>
                  <div style={{ fontSize: 15, fontWeight: 900, color: "#15803D", fontFamily: "monospace", letterSpacing: "1px" }}>{upsellCouponCode}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(upsellCouponCode);
                    setUpsellCopied(true);
                    setTimeout(() => setUpsellCopied(false), 2000);
                  }}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 8,
                    background: upsellCopied ? "#15803D" : "#DCFCE7",
                    color: upsellCopied ? "#fff" : "#15803D",
                    border: "none",
                    fontWeight: 700,
                    fontSize: 12,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 4,
                    transition: "all 0.2s ease"
                  }}
                >
                  <Copy size={13} />
                  {upsellCopied ? "تم النسخ ✓" : "نسخ الكود"}
                </button>
              </div>
            )}

            <button
              className="cta-button"
              style={{ marginBottom:8, background:"#15803D" }}
              onClick={() => handleUpsellAdd(upsellProduct)}
            >
              <ShoppingCart size={16} /> أضف للطلب القادم بالخصم
            </button>
            <button
              style={{ width:"100%", padding:"10px", borderRadius:12, background:"var(--teal-light)", color:"var(--teal-dark)", fontWeight:700, border:"none", cursor:"pointer", fontFamily:"inherit", fontSize:13 }}
              onClick={() => { setUpsellProduct(null); clearInterval(upsellTimerRef.current!); }}
            >
              لا شكراً، تخطي
            </button>
          </div>
        </div>
      )}

      {/* ===== Luxury Interactive Modals (VARDE & LEDGE) ===== */}
      {isVardeOpen && (
        <VardeVirtualTryOn
          assets={fashionAssets}
          products={products}
          onAddToCart={addFashionToCart}
          onOpenSneakerStage={() => {
            setIsVardeOpen(false);
            setIsLedgeOpen(true);
          }}
          onClose={() => setIsVardeOpen(false)}
        />
      )}

      {isLedgeOpen && (
        <LedgeShoePedestal
          assets={fashionAssets}
          onAddToCart={addFashionToCart}
          onOpenFittingRoom={() => {
            setIsLedgeOpen(false);
            setIsVardeOpen(true);
          }}
          onClose={() => setIsLedgeOpen(false)}
        />
      )}
    </div>
  );
}
