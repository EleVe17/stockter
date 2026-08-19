'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import {
  Home, Package, ShoppingCart, BarChart3, Menu, Search, Plus, ChevronRight,
  ChevronLeft, X, Share2, Download, Image as ImageIcon, AlertTriangle,
  TrendingUp, Settings, Users, Receipt, Check, Minus, Store, Trash2
} from 'lucide-react';

/* ---------------------------------------------------------
   Tokens
   bg:        #F6F6F7
   surface:   #FFFFFF
   border:    #E4E4E7
   text:      #1C1C1E / #6B6B70
   accent:    #2F4B7C  (accent-light #EAF0F8)
   success:   #16A34A  (light #EAF7EC)
   warning:   #B45309  (light #FBF1DF)
   danger:    #DC2626  (light #FCEAEA)
--------------------------------------------------------- */

const ACCENT = '#2F4B7C';
const ACCENT_LIGHT = '#EAF0F8';

const currency = (n) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n || 0);

const uid = (p) => `${p}_${Math.random().toString(36).slice(2, 9)}`;

const todayISO = () => new Date().toISOString().slice(0, 10);

function Badge({ tone = 'neutral', children }) {
  const tones = {
    success: { bg: '#EAF7EC', fg: '#16A34A' },
    warning: { bg: '#FBF1DF', fg: '#B45309' },
    danger: { bg: '#FCEAEA', fg: '#DC2626' },
    neutral: { bg: '#F1F1F2', fg: '#6B6B70' },
    accent: { bg: ACCENT_LIGHT, fg: ACCENT },
  };
  const t = tones[tone];
  return (
    <span
      className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium"
      style={{ background: t.bg, color: t.fg }}
    >
      {children}
    </span>
  );
}

function StockBadge({ stock, minStock }) {
  if (stock <= 0) return <Badge tone="danger">Sin stock</Badge>;
  if (stock <= minStock) return <Badge tone="warning">Quedan {stock}</Badge>;
  return <Badge tone="success">{stock} disponibles</Badge>;
}

function BottomSheet({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center md:justify-center">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative w-full md:max-w-md bg-white rounded-t-2xl md:rounded-xl max-h-[88vh] overflow-y-auto border border-zinc-200">
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-100 sticky top-0 bg-white">
          <h3 className="text-[15px] font-semibold text-zinc-900">{title}</h3>
          <button onClick={onClose} className="p-1.5 rounded-md hover:bg-zinc-100">
            <X size={18} className="text-zinc-500" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div className="mb-4">
      <label className="block text-[13px] font-medium text-zinc-600 mb-1.5">{label}</label>
      {children}
    </div>
  );
}

const inputCls =
  'w-full h-11 rounded-lg border border-zinc-200 px-3 text-[15px] text-zinc-900 placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-offset-0';

export default function App() {
  const router = useRouter();
  const [view, setView] = useState('dashboard');
  const [sections, setSections] = useState([]);
  const [products, setProducts] = useState([]);
  const [sales, setSales] = useState([]);
  const [activeSectionId, setActiveSectionId] = useState(null);
  const [activeReceiptId, setActiveReceiptId] = useState(null);

  const [loading, setLoading] = useState(true);
  const [businessId, setBusinessId] = useState(null);
  const [business, setBusiness] = useState(null);
  const [userId, setUserId] = useState(null);

  // ---- mapear filas de Supabase (snake_case) al formato que usa la UI ----
  const mapProduct = (p) => ({
    id: p.id, sectionId: p.section_id, name: p.name, variant: p.variant || '',
    cost: Number(p.cost), price: Number(p.price), stock: p.stock, minStock: p.min_stock,
    sku: p.sku || '', favorite: p.favorite,
  });
  const mapSale = (s) => ({
    id: s.id, number: s.number, date: (s.created_at || '').slice(0, 10),
    client: s.client_name || '', payMethod: s.payment_method, discount: Number(s.discount || 0),
    items: (s.sale_items || []).map((it) => ({
      productId: it.product_id, name: it.name, qty: it.quantity, price: Number(it.unit_price),
    })),
  });

  // ---- carga inicial: sesión, negocio, secciones, productos, ventas ----
  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        router.push('/login');
        return;
      }
      setUserId(session.user.id);

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('business_id')
        .eq('id', session.user.id)
        .single();

      if (profileError || !profile) {
        showToast('Tu usuario todavía no tiene un negocio asignado.');
        setLoading(false);
        return;
      }
      setBusinessId(profile.business_id);

      const [{ data: sectionRows }, { data: productRows }, { data: saleRows }, { data: businessRow }] = await Promise.all([
        supabase.from('sections').select('*').eq('business_id', profile.business_id).order('position'),
        supabase.from('products').select('*').eq('business_id', profile.business_id),
        supabase
          .from('sales')
          .select('*, sale_items(*)')
          .eq('business_id', profile.business_id)
          .order('number', { ascending: false }),
        supabase.from('businesses').select('*').eq('id', profile.business_id).single(),
      ]);

      setSections(sectionRows || []);
      setProducts((productRows || []).map(mapProduct));
      setSales((saleRows || []).map(mapSale));
      setBusiness(businessRow || null);
      setLoading(false);
    })();
  }, []);

  const saveBusiness = async (updated) => {
    const { data, error } = await supabase
      .from('businesses')
      .update({
        name: updated.name,
        phone: updated.phone || null,
        address: updated.address || null,
        receipt_note: updated.receipt_note || null,
        currency: updated.currency || 'ARS',
        logo_url: updated.logo_url || null,
      })
      .eq('id', businessId)
      .select()
      .single();

    if (error || !data) {
      showToast('No se pudo guardar');
      return;
    }
    setBusiness(data);
    showToast('Configuración guardada ✓');
  };

  const [cart, setCart] = useState([]);
  const [saleSearch, setSaleSearch] = useState('');
  const [payMethod, setPayMethod] = useState('Efectivo');
  const [clientName, setClientName] = useState('');
  const [discount, setDiscount] = useState('0');

  const [invSearch, setInvSearch] = useState('');
  const [showSectionModal, setShowSectionModal] = useState(false);
  const [showProductModal, setShowProductModal] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2200);
  };

  const productById = (id) => products.find((p) => p.id === id);
  const sectionById = (id) => sections.find((s) => s.id === id);

  const lowStock = useMemo(
    () => products.filter((p) => p.stock > 0 && p.stock <= p.minStock),
    [products]
  );
  const outOfStock = useMemo(() => products.filter((p) => p.stock <= 0), [products]);

  const todaySales = useMemo(() => sales.filter((s) => s.date === todayISO()), [sales]);
  const saleTotal = (s) => s.items.reduce((sum, it) => sum + it.qty * it.price, 0) - (s.discount || 0);
  const todayRevenue = useMemo(() => todaySales.reduce((sum, s) => sum + saleTotal(s), 0), [todaySales]);
  const monthRevenue = useMemo(() => sales.reduce((sum, s) => sum + saleTotal(s), 0), [sales]);

  const estimatedProfit = useMemo(() => {
    return sales.reduce((sum, s) => {
      const cost = s.items.reduce((c, it) => {
        const prod = productById(it.productId);
        return c + (prod ? prod.cost * it.qty : 0);
      }, 0);
      return sum + (saleTotal(s) - cost);
    }, 0);
  }, [sales, products]);

  const topSelling = useMemo(() => {
    const counts = {};
    sales.forEach((s) =>
      s.items.forEach((it) => {
        counts[it.productId] = (counts[it.productId] || 0) + it.qty;
      })
    );
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([id, qty]) => ({ product: productById(id), qty }))
      .filter((x) => x.product);
  }, [sales, products]);

  const totalStockUnits = useMemo(() => products.reduce((s, p) => s + p.stock, 0), [products]);

  // ---- cart helpers ----
  const addToCart = (productId) => {
    setCart((c) => {
      const existing = c.find((i) => i.productId === productId);
      if (existing) {
        return c.map((i) => (i.productId === productId ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...c, { productId, qty: 1 }];
    });
  };
  const changeQty = (productId, delta) => {
    setCart((c) =>
      c
        .map((i) => (i.productId === productId ? { ...i, qty: Math.max(1, i.qty + delta) } : i))
        .filter((i) => i.qty > 0)
    );
  };
  const removeFromCart = (productId) => setCart((c) => c.filter((i) => i.productId !== productId));

  const cartSubtotal = cart.reduce((sum, i) => {
    const p = productById(i.productId);
    return sum + (p ? p.price * i.qty : 0);
  }, 0);
  const cartTotal = Math.max(0, cartSubtotal - Number(discount || 0));

  const confirmSale = async () => {
    if (cart.length === 0 || !businessId) return;

    const lineItems = cart.map((i) => {
      const p = productById(i.productId);
      return { p, qty: i.qty, name: p.name + (p.variant ? ` · ${p.variant}` : '') };
    });
    const totalToCharge = cartTotal;
    const discountValue = Number(discount || 0);

    // 1. crear la venta (el número de comprobante lo asigna un trigger en la base)
    const { data: saleRow, error: saleError } = await supabase
      .from('sales')
      .insert({
        business_id: businessId,
        user_id: userId,
        client_name: clientName || null,
        payment_method: payMethod,
        subtotal: cartSubtotal,
        discount: discountValue,
        total: totalToCharge,
      })
      .select()
      .single();

    if (saleError || !saleRow) {
      showToast('No se pudo registrar la venta');
      return;
    }

    // 2. crear los items de la venta
    const { error: itemsError } = await supabase.from('sale_items').insert(
      lineItems.map((li) => ({
        sale_id: saleRow.id,
        product_id: li.p.id,
        name: li.name,
        quantity: li.qty,
        unit_price: li.p.price,
      }))
    );
    if (itemsError) {
      showToast('La venta se creó pero fallaron los productos');
    }

    // 3. crear el comprobante (link público)
    await supabase.from('receipts').insert({ sale_id: saleRow.id });

    // 4. descontar stock y registrar el movimiento de cada producto
    for (const li of lineItems) {
      await supabase
        .from('products')
        .update({ stock: Math.max(0, li.p.stock - li.qty) })
        .eq('id', li.p.id);
      await supabase.from('stock_movements').insert({
        business_id: businessId,
        product_id: li.p.id,
        user_id: userId,
        type: 'out',
        quantity: li.qty,
        reason: `Venta #${saleRow.number}`,
      });
    }

    // 5. actualizar el estado local para que se vea al instante
    const newSale = mapSale({ ...saleRow, sale_items: lineItems.map((li) => ({
      product_id: li.p.id, name: li.name, quantity: li.qty, unit_price: li.p.price,
    })) });
    setSales((s) => [newSale, ...s]);
    setProducts((prods) =>
      prods.map((p) => {
        const inCart = cart.find((i) => i.productId === p.id);
        return inCart ? { ...p, stock: Math.max(0, p.stock - inCart.qty) } : p;
      })
    );
    setCart([]);
    setClientName('');
    setDiscount('0');
    setActiveReceiptId(newSale.id);
    setView('receipt');
    showToast('Venta registrada ✓');
  };

  // ---- add section / product ----
  const [sectionForm, setSectionForm] = useState({ name: '', icon: '📦', color: ACCENT });
  const [productForm, setProductForm] = useState({
    name: '', variant: '', cost: '', price: '', stock: '', minStock: '', sku: '',
  });

  const createSection = async () => {
    if (!sectionForm.name.trim() || !businessId) return;
    const { data, error } = await supabase
      .from('sections')
      .insert({
        business_id: businessId,
        name: sectionForm.name.trim(),
        icon: sectionForm.icon || '📦',
        color: sectionForm.color,
        position: sections.length,
      })
      .select()
      .single();

    if (error || !data) {
      showToast('No se pudo crear la sección');
      return;
    }
    setSections((arr) => [...arr, data]);
    setSectionForm({ name: '', icon: '📦', color: ACCENT });
    setShowSectionModal(false);
    showToast('Sección creada ✓');
  };

  const createProduct = async () => {
    if (!productForm.name.trim() || !activeSectionId || !businessId) return;
    const { data, error } = await supabase
      .from('products')
      .insert({
        business_id: businessId,
        section_id: activeSectionId,
        name: productForm.name.trim(),
        variant: productForm.variant.trim() || null,
        cost: Number(productForm.cost || 0),
        price: Number(productForm.price || 0),
        stock: Number(productForm.stock || 0),
        min_stock: Number(productForm.minStock || 1),
        sku: productForm.sku.trim() || null,
        favorite: false,
      })
      .select()
      .single();

    if (error || !data) {
      showToast('No se pudo crear el producto');
      return;
    }
    setProducts((arr) => [...arr, mapProduct(data)]);
    setProductForm({ name: '', variant: '', cost: '', price: '', stock: '', minStock: '', sku: '' });
    setShowProductModal(false);
    showToast('Producto agregado ✓');
  };

  const filteredInventoryProducts = (sectionId) => products.filter((p) => p.sectionId === sectionId);

  const globalSearchResults = useMemo(() => {
    if (!invSearch.trim()) return [];
    const q = invSearch.toLowerCase();
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.variant || '').toLowerCase().includes(q)
    );
  }, [invSearch, products]);

  const saleSearchResults = useMemo(() => {
    if (!saleSearch.trim()) return products.filter((p) => p.favorite);
    const q = saleSearch.toLowerCase();
    return products.filter((p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q));
  }, [saleSearch, products]);

  const navItems = [
    { key: 'dashboard', label: 'Inicio', icon: Home },
    { key: 'inventory', label: 'Inventario', icon: Package },
    { key: 'sales', label: 'Ventas', icon: ShoppingCart },
    { key: 'reports', label: 'Reportes', icon: BarChart3 },
  ];

  const goto = (v) => {
    setView(v);
    setMoreOpen(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F6F7] flex items-center justify-center">
        <p className="text-[14px] text-zinc-500">Cargando...</p>
      </div>
    );
  }

  if (!businessId) {
    return (
      <div className="min-h-screen bg-[#F6F6F7] flex items-center justify-center px-4">
        <p className="text-[14px] text-zinc-500 text-center">
          Tu usuario todavía no tiene un negocio asignado. Revisá la tabla "profiles" en Supabase.
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F6F7] text-zinc-900" style={{ fontFamily: 'Inter, system-ui, -apple-system, sans-serif' }}>
      {/* Desktop sidebar */}
      <aside className="hidden md:flex fixed left-0 top-0 h-full w-60 bg-white border-r border-zinc-200 flex-col z-30">
        <div className="flex items-center gap-2.5 px-5 h-16 border-b border-zinc-100">
          <div className="h-8 w-8 rounded-lg flex items-center justify-center" style={{ background: ACCENT }}>
            <Store size={16} color="white" />
          </div>
          <span className="font-semibold text-[15px]">{business?.name || 'Mi Negocio'}</span>
        </div>
        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.key}
              onClick={() => goto(item.key)}
              className={`w-full flex items-center gap-3 px-3 h-10 rounded-lg text-[14px] font-medium transition-colors ${
                view === item.key ? '' : 'text-zinc-600 hover:bg-zinc-50'
              }`}
              style={view === item.key ? { background: ACCENT_LIGHT, color: ACCENT } : {}}
            >
              <item.icon size={18} />
              {item.label}
            </button>
          ))}
          <button
            onClick={() => goto('more')}
            className={`w-full flex items-center gap-3 px-3 h-10 rounded-lg text-[14px] font-medium transition-colors ${
              view === 'more' ? '' : 'text-zinc-600 hover:bg-zinc-50'
            }`}
            style={view === 'more' ? { background: ACCENT_LIGHT, color: ACCENT } : {}}
          >
            <Settings size={18} />
            Configuración
          </button>
        </nav>
        <div className="px-5 py-4 border-t border-zinc-100">
          <button
            onClick={() => {
              setCart([]);
              setView('newSale');
            }}
            className="w-full h-10 rounded-lg text-white text-[14px] font-semibold flex items-center justify-center gap-2"
            style={{ background: ACCENT }}
          >
            <Plus size={16} /> Nueva venta
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="md:pl-60 pb-24 md:pb-8 min-h-screen">
        <div className="max-w-3xl mx-auto px-4 pt-5 md:pt-8">
          {view === 'dashboard' && (
            <Dashboard
              todayRevenue={todayRevenue}
              totalStockUnits={totalStockUnits}
              estimatedProfit={estimatedProfit}
              lowStock={lowStock}
              outOfStock={outOfStock}
              sales={sales}
              saleTotal={saleTotal}
              topSelling={topSelling}
              onNewSale={() => {
                setCart([]);
                setView('newSale');
              }}
              onAddProduct={() => {
                if (sections[0]) {
                  setActiveSectionId(sections[0].id);
                  setShowProductModal(true);
                  setView('inventory');
                }
              }}
              onSeeReceipt={(id) => {
                setActiveReceiptId(id);
                setView('receipt');
              }}
              onSeeLowStock={() => setView('inventory')}
            />
          )}

          {view === 'inventory' && !activeSectionId && (
            <InventoryHome
              sections={sections}
              products={products}
              invSearch={invSearch}
              setInvSearch={setInvSearch}
              searchResults={globalSearchResults}
              onOpenSection={(id) => setActiveSectionId(id)}
              onAddSection={() => setShowSectionModal(true)}
            />
          )}

          {view === 'inventory' && activeSectionId && (
            <SectionDetail
              section={sectionById(activeSectionId)}
              productList={filteredInventoryProducts(activeSectionId)}
              onBack={() => setActiveSectionId(null)}
              onAddProduct={() => setShowProductModal(true)}
            />
          )}

          {view === 'sales' && (
            <SalesHistory
              sales={sales}
              saleTotal={saleTotal}
              onOpen={(id) => {
                setActiveReceiptId(id);
                setView('receipt');
              }}
              onNewSale={() => {
                setCart([]);
                setView('newSale');
              }}
            />
          )}

          {view === 'newSale' && (
            <NewSale
              cart={cart}
              saleSearch={saleSearch}
              setSaleSearch={setSaleSearch}
              results={saleSearchResults}
              productById={productById}
              addToCart={addToCart}
              changeQty={changeQty}
              removeFromCart={removeFromCart}
              subtotal={cartSubtotal}
              discount={discount}
              setDiscount={setDiscount}
              total={cartTotal}
              payMethod={payMethod}
              setPayMethod={setPayMethod}
              clientName={clientName}
              setClientName={setClientName}
              onCancel={() => {
                setCart([]);
                setView('dashboard');
              }}
              onConfirm={confirmSale}
            />
          )}

          {view === 'receipt' && (
            <ReceiptView
              sale={sales.find((s) => s.id === activeReceiptId)}
              business={business}
              saleTotal={saleTotal}
              onBack={() => setView('sales')}
              showToast={showToast}
            />
          )}

          {view === 'reports' && (
            <Reports
              sales={sales}
              sections={sections}
              products={products}
              saleTotal={saleTotal}
              monthRevenue={monthRevenue}
              estimatedProfit={estimatedProfit}
            />
          )}

          {view === 'more' && <MoreMenu onNavigate={goto} />}

          {view === 'settings' && (
            <BusinessSettings business={business} onSave={saveBusiness} onBack={() => setView('more')} />
          )}
        </div>
      </main>

      {/* Mobile bottom nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-zinc-200 z-30">
        <div className="flex items-stretch">
          {navItems.map((item) => (
            <button
              key={item.key}
              onClick={() => goto(item.key)}
              className="flex-1 flex flex-col items-center justify-center gap-1 py-2.5"
            >
              <item.icon size={20} color={view === item.key ? ACCENT : '#9A9AA0'} />
              <span
                className="text-[11px] font-medium"
                style={{ color: view === item.key ? ACCENT : '#9A9AA0' }}
              >
                {item.label}
              </span>
            </button>
          ))}
          <button
            onClick={() => goto('more')}
            className="flex-1 flex flex-col items-center justify-center gap-1 py-2.5"
          >
            <Menu size={20} color={view === 'more' ? ACCENT : '#9A9AA0'} />
            <span className="text-[11px] font-medium" style={{ color: view === 'more' ? ACCENT : '#9A9AA0' }}>
              Más
            </span>
          </button>
        </div>
      </nav>

      {/* Floating new-sale button on mobile, dashboard/inventory only */}
      {(view === 'dashboard' || view === 'inventory') && (
        <button
          onClick={() => {
            setCart([]);
            setView('newSale');
          }}
          className="md:hidden fixed bottom-20 right-4 h-13 px-5 h-12 rounded-full text-white text-[14px] font-semibold flex items-center gap-2 shadow-md z-20"
          style={{ background: ACCENT }}
        >
          <Plus size={18} /> Venta
        </button>
      )}

      {showSectionModal && (
        <BottomSheet title="Nueva sección" onClose={() => setShowSectionModal(false)}>
          <Field label="Nombre">
            <input
              className={inputCls}
              style={{ '--tw-ring-color': ACCENT }}
              placeholder="Ej: Celulares"
              value={sectionForm.name}
              onChange={(e) => setSectionForm((f) => ({ ...f, name: e.target.value }))}
            />
          </Field>
          <Field label="Icono (emoji)">
            <input
              className={inputCls}
              maxLength={2}
              value={sectionForm.icon}
              onChange={(e) => setSectionForm((f) => ({ ...f, icon: e.target.value }))}
            />
          </Field>
          <Field label="Color">
            <div className="flex gap-2">
              {['#2F4B7C', '#8B5E3C', '#16A34A', '#6B6B70', '#B45309', '#7C3F8C'].map((c) => (
                <button
                  key={c}
                  onClick={() => setSectionForm((f) => ({ ...f, color: c }))}
                  className="h-8 w-8 rounded-full border-2"
                  style={{ background: c, borderColor: sectionForm.color === c ? '#18181B' : 'transparent' }}
                />
              ))}
            </div>
          </Field>
          <button
            onClick={createSection}
            className="w-full h-11 rounded-lg text-white font-semibold text-[15px] mt-2"
            style={{ background: ACCENT }}
          >
            Crear sección
          </button>
        </BottomSheet>
      )}

      {showProductModal && (
        <BottomSheet title="Nuevo producto" onClose={() => setShowProductModal(false)}>
          <div className="h-24 rounded-lg border border-dashed border-zinc-300 flex items-center justify-center mb-4 text-zinc-400 gap-2">
            <ImageIcon size={20} />
            <span className="text-[13px]">Agregar foto (opcional)</span>
          </div>
          <Field label="Nombre">
            <input
              className={inputCls}
              placeholder="Ej: iPhone 13 128GB"
              value={productForm.name}
              onChange={(e) => setProductForm((f) => ({ ...f, name: e.target.value }))}
            />
          </Field>
          <Field label="Variante / detalle (opcional)">
            <input
              className={inputCls}
              placeholder="Ej: Negro · 128GB"
              value={productForm.variant}
              onChange={(e) => setProductForm((f) => ({ ...f, variant: e.target.value }))}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Precio de costo">
              <input
                type="number"
                className={inputCls}
                placeholder="0"
                value={productForm.cost}
                onChange={(e) => setProductForm((f) => ({ ...f, cost: e.target.value }))}
              />
            </Field>
            <Field label="Precio de venta">
              <input
                type="number"
                className={inputCls}
                placeholder="0"
                value={productForm.price}
                onChange={(e) => setProductForm((f) => ({ ...f, price: e.target.value }))}
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Stock inicial">
              <input
                type="number"
                className={inputCls}
                placeholder="0"
                value={productForm.stock}
                onChange={(e) => setProductForm((f) => ({ ...f, stock: e.target.value }))}
              />
            </Field>
            <Field label="Stock mínimo">
              <input
                type="number"
                className={inputCls}
                placeholder="0"
                value={productForm.minStock}
                onChange={(e) => setProductForm((f) => ({ ...f, minStock: e.target.value }))}
              />
            </Field>
          </div>
          <Field label="Código / SKU (opcional)">
            <input
              className={inputCls}
              placeholder="Ej: IPH13-128"
              value={productForm.sku}
              onChange={(e) => setProductForm((f) => ({ ...f, sku: e.target.value }))}
            />
          </Field>
          <button
            onClick={createProduct}
            className="w-full h-11 rounded-lg text-white font-semibold text-[15px] mt-2"
            style={{ background: ACCENT }}
          >
            Agregar producto
          </button>
        </BottomSheet>
      )}

      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-zinc-900 text-white text-[13px] font-medium px-4 py-2.5 rounded-lg shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

/* ---------------- Dashboard ---------------- */
function Dashboard({
  todayRevenue, totalStockUnits, estimatedProfit, lowStock, outOfStock,
  sales, saleTotal, topSelling, onNewSale, onAddProduct, onSeeReceipt, onSeeLowStock,
}) {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-[22px] font-semibold text-zinc-900">Hola 👋</p>
        <p className="text-[14px] text-zinc-500">Resumen del negocio</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <MetricCard label="Ventas de hoy" value={currency(todayRevenue)} />
        <MetricCard label="Productos en stock" value={totalStockUnits} />
        <MetricCard label="Ganancia estimada" value={currency(estimatedProfit)} accent="success" />
        <MetricCard
          label="Stock bajo"
          value={lowStock.length + outOfStock.length}
          accent={lowStock.length + outOfStock.length > 0 ? 'warning' : 'neutral'}
        />
      </div>

      <div>
        <p className="text-[13px] font-medium text-zinc-500 mb-2">Acciones rápidas</p>
        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={onNewSale}
            className="h-11 rounded-lg text-white text-[14px] font-semibold flex items-center justify-center gap-2"
            style={{ background: ACCENT }}
          >
            <Plus size={16} /> Nueva venta
          </button>
          <button
            onClick={onAddProduct}
            className="h-11 rounded-lg border border-zinc-200 bg-white text-zinc-700 text-[14px] font-semibold flex items-center justify-center gap-2"
          >
            <Plus size={16} /> Producto
          </button>
        </div>
      </div>

      {(lowStock.length > 0 || outOfStock.length > 0) && (
        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="text-[13px] font-medium text-zinc-500">Productos con stock bajo</p>
            <button onClick={onSeeLowStock} className="text-[12px] font-medium" style={{ color: ACCENT }}>
              Ver todo
            </button>
          </div>
          <div className="bg-white rounded-lg border border-zinc-200 divide-y divide-zinc-100">
            {[...outOfStock, ...lowStock].slice(0, 4).map((p) => (
              <div key={p.id} className="flex items-center justify-between px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <AlertTriangle size={16} className={p.stock <= 0 ? 'text-red-600' : 'text-amber-600'} />
                  <span className="text-[14px] text-zinc-800">{p.name}</span>
                </div>
                <StockBadge stock={p.stock} minStock={p.minStock} />
              </div>
            ))}
          </div>
        </div>
      )}

      {topSelling.length > 0 && (
        <div>
          <p className="text-[13px] font-medium text-zinc-500 mb-2">Productos más vendidos</p>
          <div className="bg-white rounded-lg border border-zinc-200 divide-y divide-zinc-100">
            {topSelling.map(({ product, qty }) => (
              <div key={product.id} className="flex items-center justify-between px-4 py-3">
                <span className="text-[14px] text-zinc-800">{product.name}</span>
                <span className="text-[13px] text-zinc-500">{qty} vendidos</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <p className="text-[13px] font-medium text-zinc-500 mb-2">Últimos movimientos</p>
        <div className="bg-white rounded-lg border border-zinc-200 divide-y divide-zinc-100">
          {sales.slice(0, 5).map((s) => (
            <button
              key={s.id}
              onClick={() => onSeeReceipt(s.id)}
              className="w-full flex items-center justify-between px-4 py-3 text-left"
            >
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-full flex items-center justify-center" style={{ background: ACCENT_LIGHT }}>
                  <Receipt size={14} color={ACCENT} />
                </div>
                <div>
                  <p className="text-[14px] text-zinc-800">Venta #{s.number}</p>
                  <p className="text-[12px] text-zinc-500">{s.items.length} producto(s) · {s.payMethod}</p>
                </div>
              </div>
              <span className="text-[14px] font-medium text-zinc-800">{currency(saleTotal(s))}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function MetricCard({ label, value, accent = 'neutral' }) {
  const colors = {
    neutral: '#18181B',
    success: '#16A34A',
    warning: '#B45309',
  };
  return (
    <div className="bg-white rounded-lg border border-zinc-200 p-4">
      <p className="text-[12px] text-zinc-500 mb-1">{label}</p>
      <p className="text-[19px] font-semibold" style={{ color: colors[accent] }}>
        {value}
      </p>
    </div>
  );
}

/* ---------------- Inventory ---------------- */
function InventoryHome({ sections, products, invSearch, setInvSearch, searchResults, onOpenSection, onAddSection }) {
  return (
    <div className="space-y-5">
      <p className="text-[20px] font-semibold">Inventario</p>

      <div className="relative">
        <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
        <input
          className="w-full h-11 rounded-lg border border-zinc-200 bg-white pl-10 pr-3 text-[15px] placeholder-zinc-400 focus:outline-none"
          placeholder="Buscar productos..."
          value={invSearch}
          onChange={(e) => setInvSearch(e.target.value)}
        />
      </div>

      {invSearch.trim() ? (
        <div className="bg-white rounded-lg border border-zinc-200 divide-y divide-zinc-100">
          {searchResults.length === 0 && (
            <p className="px-4 py-6 text-center text-[14px] text-zinc-500">Sin resultados para "{invSearch}"</p>
          )}
          {searchResults.map((p) => (
            <div key={p.id} className="flex items-center justify-between px-4 py-3">
              <div>
                <p className="text-[14px] text-zinc-800">{p.name}</p>
                <p className="text-[12px] text-zinc-500">{p.sku}</p>
              </div>
              <StockBadge stock={p.stock} minStock={p.minStock} />
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            {sections.map((s) => {
              const count = products.filter((p) => p.sectionId === s.id).length;
              return (
                <button
                  key={s.id}
                  onClick={() => onOpenSection(s.id)}
                  className="bg-white rounded-lg border border-zinc-200 p-4 text-left"
                >
                  <div
                    className="h-9 w-9 rounded-lg flex items-center justify-center text-[16px] mb-3"
                    style={{ background: s.color + '1A' }}
                  >
                    {s.icon}
                  </div>
                  <p className="text-[14px] font-medium text-zinc-800">{s.name}</p>
                  <p className="text-[12px] text-zinc-500">{count} producto{count !== 1 ? 's' : ''}</p>
                </button>
              );
            })}
          </div>
          <button
            onClick={onAddSection}
            className="w-full h-11 rounded-lg border border-dashed border-zinc-300 text-zinc-600 text-[14px] font-medium flex items-center justify-center gap-2"
          >
            <Plus size={16} /> Crear sección
          </button>
        </>
      )}
    </div>
  );
}

function SectionDetail({ section, productList, onBack, onAddProduct }) {
  if (!section) return null;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button onClick={onBack} className="p-1.5 -ml-1.5 rounded-md hover:bg-zinc-100">
          <ChevronLeft size={20} />
        </button>
        <span className="text-[18px]">{section.icon}</span>
        <p className="text-[18px] font-semibold">{section.name}</p>
      </div>

      <button
        onClick={onAddProduct}
        className="w-full h-11 rounded-lg text-white text-[14px] font-semibold flex items-center justify-center gap-2"
        style={{ background: ACCENT }}
      >
        <Plus size={16} /> Agregar producto
      </button>

      <div className="space-y-2.5">
        {productList.length === 0 && (
          <p className="text-center text-[14px] text-zinc-500 py-8">Todavía no hay productos en esta sección.</p>
        )}
        {productList.map((p) => (
          <div key={p.id} className="bg-white rounded-lg border border-zinc-200 p-3.5 flex gap-3">
            <div className="h-14 w-14 rounded-lg bg-zinc-100 flex items-center justify-center shrink-0">
              <ImageIcon size={18} className="text-zinc-400" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[14px] font-medium text-zinc-800 truncate">{p.name}</p>
              {p.variant && <p className="text-[12px] text-zinc-500">{p.variant}</p>}
              <div className="flex items-center justify-between mt-1.5">
                <span className="text-[14px] font-semibold text-zinc-900">{currency(p.price)}</span>
                <StockBadge stock={p.stock} minStock={p.minStock} />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Sales history ---------------- */
function SalesHistory({ sales, saleTotal, onOpen, onNewSale }) {
  const [filter, setFilter] = useState('Hoy');
  const filters = ['Hoy', '7 días', 'Este mes'];
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-[20px] font-semibold">Ventas</p>
        <button
          onClick={onNewSale}
          className="h-9 px-3 rounded-lg text-white text-[13px] font-semibold flex items-center gap-1.5"
          style={{ background: ACCENT }}
        >
          <Plus size={14} /> Nueva
        </button>
      </div>

      <div className="flex gap-2">
        {filters.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className="h-8 px-3 rounded-full text-[13px] font-medium border"
            style={
              filter === f
                ? { background: ACCENT_LIGHT, color: ACCENT, borderColor: 'transparent' }
                : { borderColor: '#E4E4E7', color: '#6B6B70' }
            }
          >
            {f}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-lg border border-zinc-200 divide-y divide-zinc-100">
        {sales.length === 0 && <p className="px-4 py-8 text-center text-[14px] text-zinc-500">Todavía no hay ventas registradas.</p>}
        {sales.map((s) => (
          <button key={s.id} onClick={() => onOpen(s.id)} className="w-full flex items-center justify-between px-4 py-3.5 text-left">
            <div>
              <p className="text-[14px] font-medium text-zinc-800">Venta #{s.number}</p>
              <p className="text-[12px] text-zinc-500">{s.client || 'Cliente sin nombre'} · {s.payMethod}</p>
            </div>
            <div className="text-right">
              <p className="text-[14px] font-semibold text-zinc-900">{currency(saleTotal(s))}</p>
              <p className="text-[12px] text-zinc-400">{s.date}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------------- New sale ---------------- */
function NewSale({
  cart, saleSearch, setSaleSearch, results, productById, addToCart, changeQty, removeFromCart,
  subtotal, discount, setDiscount, total, payMethod, setPayMethod, clientName, setClientName,
  onCancel, onConfirm,
}) {
  const methods = ['Efectivo', 'Transferencia', 'Tarjeta', 'Otro'];
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <button onClick={onCancel} className="p-1.5 -ml-1.5 rounded-md hover:bg-zinc-100">
          <ChevronLeft size={20} />
        </button>
        <p className="text-[18px] font-semibold">Nueva venta</p>
      </div>

      <div className="relative">
        <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
        <input
          className="w-full h-11 rounded-lg border border-zinc-200 bg-white pl-10 pr-3 text-[15px] placeholder-zinc-400 focus:outline-none"
          placeholder="Buscar producto para agregar..."
          value={saleSearch}
          onChange={(e) => setSaleSearch(e.target.value)}
        />
      </div>

      {!saleSearch.trim() && <p className="text-[12px] font-medium text-zinc-500">Venta rápida — favoritos</p>}
      <div className="grid grid-cols-2 gap-2.5">
        {results.map((p) => (
          <button
            key={p.id}
            onClick={() => addToCart(p.id)}
            disabled={p.stock <= 0}
            className="bg-white rounded-lg border border-zinc-200 p-3 text-left disabled:opacity-40"
          >
            <p className="text-[13px] font-medium text-zinc-800 truncate">{p.name}</p>
            <div className="flex items-center justify-between mt-1">
              <span className="text-[13px] text-zinc-600">{currency(p.price)}</span>
              <Plus size={14} color={ACCENT} />
            </div>
          </button>
        ))}
        {results.length === 0 && (
          <p className="col-span-2 text-center text-[13px] text-zinc-400 py-4">Sin resultados</p>
        )}
      </div>

      {cart.length > 0 && (
        <div className="space-y-2.5">
          <p className="text-[12px] font-medium text-zinc-500">Productos en la venta</p>
          {cart.map((i) => {
            const p = productById(i.productId);
            if (!p) return null;
            return (
              <div key={i.productId} className="bg-white rounded-lg border border-zinc-200 p-3 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] font-medium text-zinc-800 truncate">{p.name}</p>
                  <p className="text-[12px] text-zinc-500">{currency(p.price)} c/u</p>
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => changeQty(i.productId, -1)} className="h-7 w-7 rounded-md border border-zinc-200 flex items-center justify-center">
                    <Minus size={13} />
                  </button>
                  <span className="w-6 text-center text-[14px] font-medium">{i.qty}</span>
                  <button onClick={() => changeQty(i.productId, 1)} className="h-7 w-7 rounded-md border border-zinc-200 flex items-center justify-center">
                    <Plus size={13} />
                  </button>
                </div>
                <button onClick={() => removeFromCart(i.productId)} className="p-1.5 text-zinc-400">
                  <Trash2 size={15} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="space-y-3">
        <Field label="Cliente (opcional)">
          <input
            className={inputCls}
            placeholder="Nombre del cliente"
            value={clientName}
            onChange={(e) => setClientName(e.target.value)}
          />
        </Field>

        <Field label="Método de pago">
          <div className="grid grid-cols-4 gap-2">
            {methods.map((m) => (
              <button
                key={m}
                onClick={() => setPayMethod(m)}
                className="h-9 rounded-lg text-[12px] font-medium border"
                style={
                  payMethod === m
                    ? { background: ACCENT_LIGHT, color: ACCENT, borderColor: 'transparent' }
                    : { borderColor: '#E4E4E7', color: '#6B6B70' }
                }
              >
                {m}
              </button>
            ))}
          </div>
        </Field>

        <Field label="Descuento ($)">
          <input
            type="number"
            className={inputCls}
            placeholder="0"
            value={discount}
            onChange={(e) => setDiscount(e.target.value)}
          />
        </Field>
      </div>

      <div className="bg-white rounded-lg border border-zinc-200 p-4 space-y-1.5">
        <div className="flex justify-between text-[13px] text-zinc-500">
          <span>Subtotal</span>
          <span>{currency(subtotal)}</span>
        </div>
        <div className="flex justify-between text-[13px] text-zinc-500">
          <span>Descuento</span>
          <span>- {currency(Number(discount || 0))}</span>
        </div>
        <div className="flex justify-between text-[16px] font-semibold text-zinc-900 pt-1.5 border-t border-zinc-100 mt-1.5">
          <span>Total</span>
          <span>{currency(total)}</span>
        </div>
      </div>

      <button
        onClick={onConfirm}
        disabled={cart.length === 0}
        className="w-full h-12 rounded-lg text-white text-[15px] font-semibold flex items-center justify-center gap-2 disabled:opacity-40"
        style={{ background: ACCENT }}
      >
        <Check size={18} /> Confirmar venta
      </button>
    </div>
  );
}

/* ---------------- Receipt ---------------- */
function ReceiptView({ sale, business, saleTotal, onBack, showToast }) {
  if (!sale) return null;
  const subtotal = sale.items.reduce((s, it) => s + it.qty * it.price, 0);
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button onClick={onBack} className="p-1.5 -ml-1.5 rounded-md hover:bg-zinc-100">
          <ChevronLeft size={20} />
        </button>
        <p className="text-[18px] font-semibold">Comprobante</p>
      </div>

      <div className="bg-white rounded-lg border border-zinc-200 p-5">
        <div className="text-center mb-4 pb-4 border-b border-dashed border-zinc-200">
          <p className="text-[15px] font-semibold text-zinc-900">{business?.name || 'Mi Negocio'}</p>
          <p className="text-[12px] text-zinc-500">Comprobante de venta</p>
        </div>

        <div className="flex justify-between text-[13px] mb-1">
          <span className="text-zinc-500">Venta</span>
          <span className="font-medium text-zinc-800">#{sale.number}</span>
        </div>
        <div className="flex justify-between text-[13px] mb-1">
          <span className="text-zinc-500">Fecha</span>
          <span className="font-medium text-zinc-800">{sale.date}</span>
        </div>
        <div className="flex justify-between text-[13px] mb-4">
          <span className="text-zinc-500">Cliente</span>
          <span className="font-medium text-zinc-800">{sale.client || '—'}</span>
        </div>

        <div className="space-y-2 mb-4 pb-4 border-b border-dashed border-zinc-200">
          {sale.items.map((it, idx) => (
            <div key={idx} className="flex justify-between text-[13px]">
              <span className="text-zinc-700">{it.qty} × {it.name}</span>
              <span className="text-zinc-800">{currency(it.qty * it.price)}</span>
            </div>
          ))}
        </div>

        <div className="space-y-1 mb-4">
          <div className="flex justify-between text-[13px] text-zinc-500">
            <span>Subtotal</span>
            <span>{currency(subtotal)}</span>
          </div>
          {sale.discount > 0 && (
            <div className="flex justify-between text-[13px] text-zinc-500">
              <span>Descuento</span>
              <span>- {currency(sale.discount)}</span>
            </div>
          )}
          <div className="flex justify-between text-[17px] font-semibold text-zinc-900 pt-1">
            <span>Total</span>
            <span>{currency(saleTotal(sale))}</span>
          </div>
        </div>

        <div className="text-center">
          <Badge tone="accent">{sale.payMethod}</Badge>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <button
          onClick={() => showToast('Listo para compartir')}
          className="h-11 rounded-lg border border-zinc-200 bg-white flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-zinc-700"
        >
          <Share2 size={16} />
          Compartir
        </button>
        <button
          onClick={() => showToast('PDF descargado')}
          className="h-11 rounded-lg border border-zinc-200 bg-white flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-zinc-700"
        >
          <Download size={16} />
          PDF
        </button>
        <button
          onClick={() => showToast('Imagen generada')}
          className="h-11 rounded-lg border border-zinc-200 bg-white flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-zinc-700"
        >
          <ImageIcon size={16} />
          Imagen
        </button>
      </div>
    </div>
  );
}

/* ---------------- Reports ---------------- */
function Reports({ sales, sections, products, saleTotal, monthRevenue, estimatedProfit }) {
  const bySection = useMemo(() => {
    const map = {};
    sales.forEach((s) =>
      s.items.forEach((it) => {
        const prod = products.find((p) => p.id === it.productId);
        if (!prod) return;
        map[prod.sectionId] = (map[prod.sectionId] || 0) + it.qty * it.price;
      })
    );
    return sections.map((s) => ({ ...s, total: map[s.id] || 0 }));
  }, [sales, products, sections]);

  const maxSectionTotal = Math.max(1, ...bySection.map((s) => s.total));
  const unitsSold = sales.reduce((sum, s) => sum + s.items.reduce((a, it) => a + it.qty, 0), 0);

  const noMovement = products.filter(
    (p) => !sales.some((s) => s.items.some((it) => it.productId === p.id))
  );

  return (
    <div className="space-y-6">
      <p className="text-[20px] font-semibold">Reportes</p>

      <div className="grid grid-cols-2 gap-3">
        <MetricCard label="Facturación" value={currency(monthRevenue)} />
        <MetricCard label="Ganancia estimada" value={currency(estimatedProfit)} accent="success" />
        <MetricCard label="Productos vendidos" value={unitsSold} />
        <MetricCard label="Ventas registradas" value={sales.length} />
      </div>

      <div>
        <p className="text-[13px] font-medium text-zinc-500 mb-2">Ventas por sección</p>
        <div className="bg-white rounded-lg border border-zinc-200 p-4 space-y-3">
          {bySection.map((s) => (
            <div key={s.id}>
              <div className="flex justify-between text-[13px] mb-1">
                <span className="text-zinc-700">{s.icon} {s.name}</span>
                <span className="font-medium text-zinc-800">{currency(s.total)}</span>
              </div>
              <div className="h-2 rounded-full bg-zinc-100 overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${(s.total / maxSectionTotal) * 100}%`, background: s.color }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {noMovement.length > 0 && (
        <div>
          <p className="text-[13px] font-medium text-zinc-500 mb-2">💤 Productos sin movimiento</p>
          <div className="bg-white rounded-lg border border-zinc-200 divide-y divide-zinc-100">
            {noMovement.slice(0, 5).map((p) => (
              <div key={p.id} className="flex items-center justify-between px-4 py-3">
                <span className="text-[14px] text-zinc-800">{p.name}</span>
                <span className="text-[12px] text-zinc-400">Sin ventas registradas</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- More menu ---------------- */
function MoreMenu({ onNavigate }) {
  const items = [
    { icon: Receipt, label: 'Comprobantes', onClick: () => onNavigate('sales') },
    { icon: Users, label: 'Usuarios', onClick: () => {} },
    { icon: Settings, label: 'Configuración del negocio', onClick: () => onNavigate('settings') },
  ];
  return (
    <div className="space-y-4">
      <p className="text-[20px] font-semibold">Más</p>
      <div className="bg-white rounded-lg border border-zinc-200 divide-y divide-zinc-100">
        {items.map((it) => (
          <button key={it.label} onClick={it.onClick} className="w-full flex items-center justify-between px-4 py-3.5">
            <div className="flex items-center gap-3">
              <it.icon size={18} className="text-zinc-500" />
              <span className="text-[14px] text-zinc-800">{it.label}</span>
            </div>
            <ChevronRight size={16} className="text-zinc-400" />
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Business settings ---------------- */
function BusinessSettings({ business, onSave, onBack }) {
  const [form, setForm] = useState({
    name: business?.name || '',
    phone: business?.phone || '',
    address: business?.address || '',
    receipt_note: business?.receipt_note || '',
    currency: business?.currency || 'ARS',
    logo_url: business?.logo_url || '',
  });
  const [saving, setSaving] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const handleSave = async () => {
    setSaving(true);
    await onSave(form);
    setSaving(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button onClick={onBack} className="p-1.5 -ml-1.5 rounded-md hover:bg-zinc-100">
          <ChevronLeft size={20} />
        </button>
        <p className="text-[18px] font-semibold">Configuración del negocio</p>
      </div>

      <div className="bg-white rounded-lg border border-zinc-200 p-4 space-y-4">
        <Field label="Nombre del negocio">
          <input className={inputCls} value={form.name} onChange={set('name')} placeholder="Mi Negocio" />
        </Field>
        <Field label="Teléfono">
          <input className={inputCls} value={form.phone} onChange={set('phone')} placeholder="Ej: 3624 123456" />
        </Field>
        <Field label="Dirección">
          <input className={inputCls} value={form.address} onChange={set('address')} placeholder="Calle, número, localidad" />
        </Field>
        <Field label="URL del logo (opcional)">
          <input className={inputCls} value={form.logo_url} onChange={set('logo_url')} placeholder="https://..." />
        </Field>
        <Field label="Moneda">
          <input className={inputCls} value={form.currency} onChange={set('currency')} placeholder="ARS" />
        </Field>
        <Field label="Texto que aparece en los comprobantes">
          <textarea
            className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-[15px] text-zinc-900 placeholder-zinc-400 focus:outline-none focus:ring-2 min-h-[80px]"
            value={form.receipt_note}
            onChange={set('receipt_note')}
            placeholder="Ej: ¡Gracias por tu compra!"
          />
        </Field>
      </div>

      <button
        onClick={handleSave}
        disabled={saving}
        className="w-full h-11 rounded-lg text-white text-[15px] font-semibold disabled:opacity-50"
        style={{ background: ACCENT }}
      >
        {saving ? 'Guardando...' : 'Guardar cambios'}
      </button>
    </div>
  );
}