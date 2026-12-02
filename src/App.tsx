import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart2,
  FlaskConical,
  History,
  Info,
  LogOut,
  PackageCheck,
  RefreshCw,
  RotateCcw,
  ShoppingCart,
  Sparkles,
  Store,
  Tent,
  UserCog,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AboutView } from './components/AboutView';
import { AccountModal } from './components/AccountModal';
import { CatalogView } from './components/CatalogView';
import { DashboardView } from './components/DashboardView';
import { HistoryView } from './components/HistoryView';
import { LoginScreen } from './components/LoginScreen';
import {
  GearFormModal,
  PickupVerificationModal,
  QrStickerModal,
  ReceiptModal,
  ReturnSettlementModal,
} from './components/Modals';
import { PosCashierView } from './components/PosCashierView';
import { ReturnsView } from './components/ReturnsView';
import { SmartPackageView } from './components/SmartPackageView';
import { SEED_GEAR_ITEMS, STORE_INFO } from './data/seedData';
import { isSupabaseConfigured } from './lib/supabase';
import { signOutStaffSession } from './services/authService';
import {
  loadInitialData,
  saveGearItem,
  saveTransactionCreated,
  saveTransactionPickup,
  saveTransactionReturn,
  setGearItemActiveStatus,
} from './services/storageService';
import {
  AuthSession,
  CartMap,
  CheckoutFlowMode,
  GearItem,
  IdentityType,
  PaymentMethod,
  RentalTransaction,
  ReturnCondition,
} from './types/erp';
import {
  calculateAvailableBeforeCart,
  calculateAvailableStockForRange,
  calculateCartTotals,
  calculateRentalDays,
  getOffsetIso,
  getTodayIso,
  reconcileCartWithAvailability,
} from './utils/rentalLogic';
import { soundFx } from './utils/soundFx';

type ActiveTab =
  | 'catalog'
  | 'pos'
  | 'ai'
  | 'returns'
  | 'history'
  | 'about'
  | 'dashboard';

const SESSION_STORAGE_KEY = 'sewagriya_active_session_v1';

function readInitialSession(): AuthSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as AuthSession;
  } catch {
    // Ignore storage issues
  }
  return null;
}

export default function App() {
  const [session, setSession] = useState<AuthSession | null>(readInitialSession);
  const [activeTab, setActiveTab] = useState<ActiveTab>('catalog');
  const [items, setItems] = useState<GearItem[]>([]);
  const [transactions, setTransactions] = useState<RentalTransaction[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);

  // Date Range (anti-double booking window)
  const [startDate, setStartDate] = useState(() => getTodayIso());
  const [endDate, setEndDate] = useState(() => getOffsetIso(2));
  const [cart, setCart] = useState<CartMap>({});
  const [verifiedCartItemIds, setVerifiedCartItemIds] = useState<number[]>([]);

  // Modals
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [receiptTx, setReceiptTx] = useState<RentalTransaction | null>(null);
  const [qrModalItem, setQrModalItem] = useState<GearItem | null>(null);
  const [gearFormOpen, setGearFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<GearItem | null>(null);
  const [archivingItem, setArchivingItem] = useState<GearItem | null>(null);
  const [isRefreshingStock, setIsRefreshingStock] = useState(false);
  const [returnTx, setReturnTx] = useState<RentalTransaction | null>(null);
  const [initialReturnQr, setInitialReturnQr] = useState<string | undefined>(undefined);
  const [pickupTx, setPickupTx] = useState<RentalTransaction | null>(null);
  const [initialPickupQr, setInitialPickupQr] = useState<string | undefined>(undefined);

  // Toast & Sound
  const [toastMsg, setToastMsg] = useState('');
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    if (!session) {
      setItems([]);
      setTransactions([]);
      setIsLoaded(false);
      return;
    }

    if (session.isDemo) {
      // Isolated sandbox: never read real store transactions or edits
      setItems(SEED_GEAR_ITEMS.map((it) => ({ ...it })));
      setTransactions([]);
      setCart({});
      setVerifiedCartItemIds([]);
      setIsLoaded(true);
      return;
    }

    let active = true;
    setIsLoaded(false);
    loadInitialData().then((res) => {
      if (!active) return;
      setItems(res.items);
      setTransactions(res.transactions);
      setIsLoaded(true);
      if (!res.ok && res.error) {
        soundFx.play('err');
        setToastMsg(res.error);
      }
    });
    return () => {
      active = false;
    };
  }, [session?.isDemo, Boolean(session)]);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(''), 2800);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  useEffect(() => {
    setCart((prev) => {
      if (Object.keys(prev).length === 0) return prev;
      const { nextCart, changed } = reconcileCartWithAvailability(
        prev,
        items,
        startDate,
        endDate,
        transactions
      );
      return changed ? nextCart : prev;
    });
  }, [items, transactions, startDate, endDate]);

  useEffect(() => {
    setVerifiedCartItemIds((prev) => prev.filter((id) => (cart[id] || 0) > 0));
  }, [cart]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
  };

  const days = useMemo(() => calculateRentalDays(startDate, endDate), [startDate, endDate]);

  const cartUnitCount = useMemo(
    () => Object.values(cart).reduce((sum, q) => sum + q, 0),
    [cart]
  );

  const activeRentalCount = useMemo(
    () => transactions.filter((tx) => tx.status !== 'Selesai').length,
    [transactions]
  );

  const activeItems = useMemo(
    () => items.filter((it) => it.isActive !== false),
    [items]
  );

const handleLogin = (newSession: AuthSession) => {
    setSession(newSession);
    try {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(newSession));
    } catch {
      // Ignore
    }
    setActiveTab('catalog');
    const roleLabel = newSession.role === 'pemilik' ? 'Pemilik' : 'Kasir';
    showToast(
      `Selamat datang ${newSession.displayName}, Anda berhasil login sebagai ${roleLabel}`
    );
  };

  const handleSessionUpdated = (updated: AuthSession) => {
    setSession(updated);
    try {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore
    }
  };

  const handleLogout = () => {
    soundFx.play('out');
    if (!session?.isDemo) {
      void signOutStaffSession();
    }
    setSession(null);
    setCart({});
    setVerifiedCartItemIds([]);
    try {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const handleRefreshStockFromServer = async () => {
    if (session?.isDemo || !isSupabaseConfigured || isRefreshingStock) return;
    setIsRefreshingStock(true);
    try {
      const res = await loadInitialData();
      if (!res.ok) {
        soundFx.play('err');
        showToast(res.error || 'Gagal menyegarkan data stok dari Supabase.');
        return;
      }
      setItems(res.items);
      setTransactions(res.transactions);
      soundFx.play('search');
      showToast('Data stok & transaksi disegarkan dari Supabase.');
    } finally {
      setIsRefreshingStock(false);
    }
  };

  const handleAddToCart = (itemId: number, markQrVerified = false): boolean => {
    const item = items.find((it) => it.id === itemId);
    if (!item) return false;
    const available = calculateAvailableStockForRange(
      item,
      startDate,
      endDate,
      transactions,
      cart
    );
    if (available <= 0) {
      soundFx.play('err');
      showToast(`Stok ${item.name} tidak tersedia pada rentang tanggal ini.`);
      return false;
    }
    soundFx.play('pop');
    setCart((prev) => ({ ...prev, [itemId]: (prev[itemId] || 0) + 1 }));
    if (markQrVerified) {
      setVerifiedCartItemIds((prev) => (prev.includes(itemId) ? prev : [...prev, itemId]));
    }
    showToast(`${item.name} masuk keranjang.`);
    return true;
  };

  const handleMarkItemQrVerified = (itemId: number) => {
    soundFx.play('pop');
    setVerifiedCartItemIds((prev) => (prev.includes(itemId) ? prev : [...prev, itemId]));
  };

  const handleClearCart = () => {
    setCart({});
    setVerifiedCartItemIds([]);
    soundFx.play('tap');
    showToast('Keranjang dikosongkan.');
  };

  const handleChangeCartQty = (itemId: number, delta: number) => {
    const item = items.find((it) => it.id === itemId);
    if (!item) return;
    const current = cart[itemId] || 0;
    const nextQty = current + delta;

    if (delta > 0) {
      const avail = calculateAvailableStockForRange(
        item,
        startDate,
        endDate,
        transactions,
        cart
      );
      if (avail <= 0) {
        soundFx.play('err');
        showToast(`Stok maksimal ${item.name} sudah tercapai.`);
        return;
      }
    }

    soundFx.play('tap');
    setCart((prev) => {
      const copy = { ...prev };
      if (nextQty <= 0) {
        delete copy[itemId];
      } else {
        copy[itemId] = nextQty;
      }
      return copy;
    });
  };

  const handleApplyPackageToCart = (
    packageItems: { itemId: number; qty: number }[],
    recommendedDays: number
  ) => {
    const nextEnd = getOffsetIso(recommendedDays, startDate);
    setEndDate(nextEnd);

    const nextCart: CartMap = {};
    let adjustedCount = 0;

    for (const rec of packageItems) {
      const gear = items.find((it) => it.id === rec.itemId);
      if (!gear) continue;
      const avail = calculateAvailableBeforeCart(gear, startDate, nextEnd, transactions);
      const chosenQty = Math.min(rec.qty, avail);
      if (chosenQty > 0) {
        nextCart[rec.itemId] = chosenQty;
      }
      if (chosenQty < rec.qty) {
        adjustedCount += 1;
      }
    }

    setCart(nextCart);
    setVerifiedCartItemIds([]);
    soundFx.play('magic');
    setActiveTab('pos');
    showToast(
      adjustedCount > 0
        ? 'Paket dimasukkan ke Keranjang POS (sebagian disesuaikan stok tersedia).'
        : 'Paket masuk ke Keranjang POS. Scan QR unit saat serah terima atau pilih Booking.'
    );
  };

  const handleCheckout = async (payload: {
    customerName: string;
    customerWa: string;
    identityType: IdentityType;
    paymentMethod: PaymentMethod;
    checkoutMode: CheckoutFlowMode;
    qrVerified: boolean;
  }): Promise<boolean> => {
    const totals = calculateCartTotals(cart, activeItems, days, payload.paymentMethod);
    if (totals.lines.length === 0) return false;

    for (const line of totals.lines) {
      const gear = activeItems.find((it) => it.id === line.itemId);
      if (!gear) continue;
      const maxAvail = calculateAvailableBeforeCart(gear, startDate, endDate, transactions);
      if (line.qty > maxAvail) {
        soundFx.play('err');
        showToast(`Stok ${gear.name} tidak mencukupi (tersedia ${maxAvail}).`);
        return false;
      }
    }

    const nextNum =
      transactions.reduce((max, t) => {
        const n = Number(t.id.replace(/\D/g, '')) || 0;
        return Math.max(max, n);
      }, 0) + 1;

    const isBooking = payload.checkoutMode === 'booking_later';

    const newTx: RentalTransaction = {
      id: `PO-${String(nextNum).padStart(4, '0')}`,
      customerName: payload.customerName,
      customerWa: payload.customerWa,
      identityType: payload.identityType,
      identityNumber: '', // Automatically scrubbed after ordering for customer privacy
      kasirName: session?.displayName || 'Kasir',
      startDate,
      endDate,
      days,
      lines: totals.lines,
      subtotal: totals.subtotal,
      discount: totals.discount,
      total: totals.total,
      paymentMethod: payload.paymentMethod,
      amountPaid: totals.amountPaid,
      remainingBalance: totals.remainingBalance,
      status: isBooking ? 'Booking' : 'Sedang Disewa',
      qrVerified: isBooking ? false : payload.qrVerified,
      pickupVerifiedAt: isBooking ? undefined : new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };

    const nextTxs = [newTx, ...transactions];
    if (!session?.isDemo) {
      const saveRes = await saveTransactionCreated(newTx, nextTxs);
      if (!saveRes.ok) {
        soundFx.play('err');
        showToast(saveRes.error || 'Gagal menyimpan transaksi ke Supabase.');
        return false;
      }
    }

    setTransactions(nextTxs);
    setCart({});
    setVerifiedCartItemIds([]);
    soundFx.play('cash');
    setReceiptTx(newTx);
    showToast(
      isBooking
        ? `Booking ${newTx.id} tersimpan${session?.isDemo ? ' (simulasi)' : ' & stok terkunci'}.`
        : `Serah terima ${newTx.id} terverifikasi QR${session?.isDemo ? ' (simulasi)' : ' & tersimpan'}!`
    );
    return true;
  };

  const handleConfirmBookingPickup = async (txId: string) => {
    let updatedTx: RentalTransaction | null = null;
    const nextTxs = transactions.map((tx) => {
      if (tx.id !== txId) return tx;
      updatedTx = {
        ...tx,
        status: 'Sedang Disewa',
        qrVerified: true,
        pickupVerifiedAt: new Date().toISOString(),
      };
      return updatedTx;
    });

    if (updatedTx && !session?.isDemo) {
      const res = await saveTransactionPickup(updatedTx, nextTxs);
      if (!res.ok) {
        soundFx.play('err');
        showToast(res.error || 'Gagal memperbarui status serah terima di Supabase.');
        return;
      }
    }

    setTransactions(nextTxs);
    soundFx.play('pop');
    showToast(`Serah terima QR ${txId} selesai. Status kini Sedang Disewa.`);
  };

  const handleConfirmReturn = async (payload: {
    txId: string;
    actualReturnDate: string;
    condition: ReturnCondition;
    lateDays: number;
    lateFine: number;
    damageCost: number;
    totalSettlementPaid: number;
    notes: string;
  }) => {
    let updatedTx: RentalTransaction | null = null;
    const nextTxs = transactions.map((tx) => {
      if (tx.id !== payload.txId) return tx;
      updatedTx = {
        ...tx,
        status: 'Selesai',
        remainingBalance: 0,
        returnRecord: {
          actualReturnDate: payload.actualReturnDate,
          condition: payload.condition,
          lateDays: payload.lateDays,
          lateFine: payload.lateFine,
          damageCost: payload.damageCost,
          totalSettlementPaid: payload.totalSettlementPaid,
          notes: payload.notes,
          processedAt: new Date().toISOString(),
        },
      };
      return updatedTx;
    });

    if (updatedTx && !session?.isDemo) {
      const res = await saveTransactionReturn(updatedTx, nextTxs);
      if (!res.ok) {
        soundFx.play('err');
        showToast(res.error || 'Gagal menyimpan data pengembalian ke Supabase.');
        return;
      }
    }

    setTransactions(nextTxs);
    soundFx.play('cash');
    showToast(`Pengembalian ${payload.txId} terverifikasi QR & stok dipulihkan.`);
  };

  const handleSaveGearItem = async (
    data: Omit<GearItem, 'id'>,
    existingId?: number
  ): Promise<boolean> => {
    if (session?.isDemo) {
      let nextList: GearItem[];
      if (existingId !== undefined) {
        nextList = items.map((it) => (it.id === existingId ? { ...data, id: existingId } : it));
        showToast(`${data.name} berhasil diperbarui (simulasi).`);
      } else {
        const nextId = items.reduce((m, it) => Math.max(m, it.id), 0) + 1;
        nextList = [{ ...data, id: nextId, isActive: data.isActive ?? true }, ...items];
        showToast(`${data.name} ditambahkan ke katalog (simulasi).`);
      }
      setItems(nextList);
      soundFx.play('add');
      return true;
    }

    const res = await saveGearItem(data, existingId, items);
    if (!res.ok || !res.data) {
      soundFx.play('err');
      showToast(res.error || 'Gagal menyimpan data alat ke Supabase.');
      return false;
    }

    setItems(res.data.items);
    soundFx.play('add');
    showToast(
      existingId !== undefined
        ? `${data.name} berhasil diperbarui.`
        : `${data.name} ditambahkan ke katalog.`
    );
    return true;
  };

  const handleConfirmToggleArchiveItem = async () => {
    if (!archivingItem) return;
    const target = archivingItem;
    const nextActive = target.isActive === false;

    if (session?.isDemo) {
      const nextList = items.map((it) =>
        it.id === target.id ? { ...it, isActive: nextActive } : it
      );
      setItems(nextList);
      setArchivingItem(null);
      soundFx.play('tap');
      showToast(
        nextActive
          ? `${target.name} diaktifkan kembali (simulasi).`
          : `${target.name} diarsipkan dari katalog (simulasi).`
      );
      return;
    }

    const res = await setGearItemActiveStatus(target.id, nextActive, items);
    if (!res.ok || !res.data) {
      soundFx.play('err');
      showToast(res.error || 'Gagal memperbarui status arsip alat di Supabase.');
      return;
    }

    setItems(res.data);
    setArchivingItem(null);
    soundFx.play('tap');
    showToast(
      nextActive
        ? `${target.name} diaktifkan kembali.`
        : `${target.name} diarsipkan (riwayat transaksi tetap aman).`
    );
  };

  const handleLoadDemoSample = () => {
    if (!session?.isDemo) return;
    const today = getTodayIso();
    const plus2 = getOffsetIso(2, today);
    const sampleTxs: RentalTransaction[] = [
      {
        id: 'DEMO-0001',
        customerName: 'Raka Maengkom (Simulasi)',
        customerWa: '081200000001',
        identityType: 'KTP',
        identityNumber: '',
        kasirName: 'Kasir (Demo)',
        startDate: today,
        endDate: plus2,
        days: 2,
        lines: [
          {
            itemId: 1,
            name: 'Tenda LWY Compass 4P',
            qrCode: 'PO-TND-001',
            unitPrice: 55000,
            unit: 'malam',
            isFlat: false,
            qty: 1,
            lineTotal: 110000,
          },
        ],
        subtotal: 110000,
        discount: 11000,
        total: 99000,
        paymentMethod: 'DP 50%',
        amountPaid: 49500,
        remainingBalance: 49500,
        status: 'Sedang Disewa',
        qrVerified: true,
        pickupVerifiedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      },
      {
        id: 'DEMO-0002',
        customerName: 'Nadia Kalalo (Simulasi)',
        customerWa: '081200000002',
        identityType: 'SIM',
        identityNumber: '',
        kasirName: 'Kasir (Demo)',
        startDate: today,
        endDate: plus2,
        days: 2,
        lines: [
          {
            itemId: 4,
            name: 'Kompor Bunga',
            qrCode: 'PO-MSK-004',
            unitPrice: 15000,
            unit: 'hari',
            isFlat: false,
            qty: 1,
            lineTotal: 30000,
          },
        ],
        subtotal: 30000,
        discount: 0,
        total: 30000,
        paymentMethod: 'Lunas',
        amountPaid: 30000,
        remainingBalance: 0,
        status: 'Booking',
        qrVerified: false,
        createdAt: new Date().toISOString(),
      },
    ];
    setTransactions(sampleTxs);
    soundFx.play('magic');
    showToast('2 contoh transaksi simulasi dimuat (hanya di memori demo).');
  };

  const handleResetDemoSandbox = () => {
    if (!session?.isDemo) return;
    setItems(SEED_GEAR_ITEMS.map((it) => ({ ...it })));
    setTransactions([]);
    setCart({});
    setVerifiedCartItemIds([]);
    soundFx.play('tap');
    showToast('Simulasi demo dikosongkan kembali.');
  };

  if (!session) {
    return <LoginScreen onLogin={handleLogin} />;
  }

  const navItems: {
    id: ActiveTab;
    label: string;
    icon: React.ReactNode;
    ownerOnly?: boolean;
    badge?: number;
  }[] = [
    { id: 'catalog', label: 'Produk', icon: <Store className="w-3.5 h-3.5" /> },
    { id: 'pos', label: 'Sewa (Kasir)', icon: <ShoppingCart className="w-3.5 h-3.5" /> },
    { id: 'ai', label: 'Paket Cerdas', icon: <Sparkles className="w-3.5 h-3.5" /> },
    {
      id: 'returns',
      label: 'Pengembalian',
      icon: <PackageCheck className="w-3.5 h-3.5" />,
      badge: activeRentalCount,
    },
    { id: 'history', label: 'Riwayat', icon: <History className="w-3.5 h-3.5" /> },
    { id: 'about', label: 'About', icon: <Info className="w-3.5 h-3.5" /> },
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: <BarChart2 className="w-3.5 h-3.5" />,
      ownerOnly: true,
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f8f6] text-[#12261d]">
      {/* Topbar */}
      <header
        className="text-white no-print"
        style={{ background: 'linear-gradient(90deg, #153d26, #0e4a38 55%, #2f8060)' }}
      >
        <div className="max-w-[1220px] mx-auto px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
            <div className="w-[30px] h-[30px] sm:w-[34px] sm:h-[34px] rounded-[9px] bg-white text-[#0e4a38] grid place-items-center shrink-0">
              <Tent className="w-4 h-4" />
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-2 min-w-0 overflow-hidden">
              <span className="font-extrabold tracking-tight sm:tracking-wide text-[12px] sm:text-[16px] leading-tight truncate max-w-full">
                PRATAMA OUTDOOR
              </span>
              <span
                className={`${
                  session.isDemo ? 'hidden sm:inline-block' : 'inline-block w-fit'
                } text-white/80 text-[9.5px] font-bold tracking-wider uppercase leading-none sm:bg-white/15 sm:text-white sm:px-2 sm:py-0.5 sm:rounded-[6px] sm:text-[10px] sm:leading-normal whitespace-nowrap`}
              >
                SEWAGRIYA
              </span>
              {session.isDemo && (
                <span className="inline-block w-fit bg-[#fef3c7] text-[#92400e] px-1.5 py-[1px] sm:px-2 sm:py-0.5 rounded-[5px] sm:rounded-[6px] text-[9px] sm:text-[10px] font-extrabold tracking-wider uppercase leading-tight whitespace-nowrap">
                  MODE DEMO
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                soundFx.play('tap');
                setActiveTab('pos');
              }}
              aria-label={`Keranjang (${cartUnitCount})`}
              className="h-8 sm:h-9 px-2 sm:px-3 rounded-[9px] bg-white/15 hover:bg-white/25 text-white text-[12px] sm:text-[13px] font-semibold inline-flex items-center justify-center gap-1 sm:gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ShoppingCart className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Keranjang ({cartUnitCount})</span>
              <span className="sm:hidden tabular-nums">{cartUnitCount}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundFx.play('tap');
                setAccountModalOpen(true);
              }}
              aria-label="Pengaturan Akun"
              className="h-8 w-8 md:w-auto sm:h-9 md:px-2.5 rounded-[9px] bg-white/10 hover:bg-white/20 text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <UserCog className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">{session.displayName}</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              aria-label={session.isDemo ? 'Keluar Demo' : 'Keluar'}
              className="h-8 sm:h-9 px-2 sm:px-2.5 rounded-[9px] border border-white/30 bg-transparent hover:bg-white/15 text-white text-[12px] sm:text-[12.5px] font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              {session.isDemo ? (
                <>
                  <span className="sm:hidden">Keluar</span>
                  <span className="hidden sm:inline">Keluar Demo</span>
                </>
              ) : (
                <span>Keluar</span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Sticky Navigation Tabs */}
      <nav
        aria-label="Navigasi Modul"
        className="bg-white border-b border-[#dde8e3] sticky top-0 z-30 no-print"
      >
        <div className="max-w-[1220px] mx-auto px-4 flex items-center gap-1.5 overflow-x-auto">
          {navItems
            .filter((t) => !t.ownerOnly || session.role === 'pemilik')
            .map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    soundFx.play('tap');
                    setActiveTab(tab.id);
                  }}
                  className={`py-3 px-3 border-b-2 text-[13.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-[#7ecfb8] rounded-t-md ${
                    isActive
                      ? 'border-[#0e4a38] text-[#0e4a38] font-bold'
                      : 'border-transparent text-[#6c7673] hover:text-[#12261d]'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {typeof tab.badge === 'number' && tab.badge > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-[#e4f3ed] text-[#0e4a38] text-[11px] font-extrabold tabular-nums">
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
        </div>
      </nav>

      {/* Main Content Container */}
      <main
        className={`max-w-[1220px] w-full mx-auto px-4 pt-4 pb-16 flex-1 ${
          receiptTx || qrModalItem ? 'no-print' : ''
        }`}
      >
        {/* Sandbox Banner when in Demo Mode */}
        {session.isDemo && (
          <div className="mb-4 p-3 rounded-[12px] bg-[#fffbeb] border border-[#fde68a] text-[#92400e] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 no-print">
            <div className="flex items-start sm:items-center gap-2 text-[12.5px]">
              <FlaskConical className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0" />
              <span>
                <strong>Mode Demo (Simulasi Terpisah):</strong> Data bersifat sementara dan{' '}
                <strong>tidak memengaruhi data asli toko</strong>.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {transactions.length === 0 ? (
                <button
                  type="button"
                  onClick={handleLoadDemoSample}
                  className="px-2.5 py-1.5 rounded-[8px] bg-[#92400e] text-white text-[12px] font-bold hover:brightness-95 cursor-pointer whitespace-nowrap"
                >
                  Isi 2 Contoh Simulasi
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleResetDemoSandbox}
                  className="px-2.5 py-1.5 rounded-[8px] border border-[#f59e0b] bg-white text-[#92400e] text-[12px] font-bold inline-flex items-center gap-1 hover:bg-[#fef3c7] cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Kosongkan Simulasi
                </button>
              )}
            </div>
          </div>
        )}

        {/* Date Bar for Anti-Double Booking (shown on operational tabs) */}
        {(activeTab === 'catalog' || activeTab === 'pos' || activeTab === 'ai') && (
          <div
            className={`bg-white border border-[#dde8e3] border-t-[3px] border-t-[#7ecfb8] rounded-[14px] p-3.5 mb-4 shadow-xs grid grid-cols-1 ${
              !session.isDemo && isSupabaseConfigured
                ? 'sm:grid-cols-[1fr_1fr_auto]'
                : 'sm:grid-cols-2'
            } gap-3 items-end no-print`}
          >
            <div
              className={`${
                !session.isDemo && isSupabaseConfigured ? 'sm:col-span-3' : 'sm:col-span-2'
              } text-[13px] font-semibold text-[#12261d] -mb-0.5`}
            >
              Pilih tanggal pinjam &amp; selesai — ketersediaan stok dihitung otomatis ({days}{' '}
              hari).
            </div>
            <div>
              <label
                htmlFor="global-start-date"
                className="block text-[12px] font-semibold text-[#6c7673] mb-1"
              >
                Tanggal Pinjam
              </label>
              <input
                id="global-start-date"
                type="date"
                value={startDate}
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) return;
                  setStartDate(val);
                  if (endDate < val) setEndDate(val);
                }}
                className="w-full rounded-[10px] border border-[#dde8e3] bg-white px-3 py-2 text-[13.5px] outline-none focus:border-[#2f8060]"
              />
            </div>

            <div>
              <label
                htmlFor="global-end-date"
                className="block text-[12px] font-semibold text-[#6c7673] mb-1"
              >
                Tanggal Selesai{' '}
                <span className="font-mono-num text-[#0e4a38] font-bold">
                  ({days} hari)
                </span>
              </label>
              <input
                id="global-end-date"
                type="date"
                value={endDate}
                min={startDate}
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) return;
                  setEndDate(val < startDate ? startDate : val);
                }}
                className="w-full rounded-[10px] border border-[#dde8e3] bg-white px-3 py-2 text-[13.5px] outline-none focus:border-[#2f8060]"
              />
            </div>

            {!session.isDemo && isSupabaseConfigured && (
              <button
                type="button"
                disabled={isRefreshingStock}
                onClick={() => void handleRefreshStockFromServer()}
                className="px-4 py-2.5 rounded-[10px] border border-[#7ecfb8] bg-[#e4f3ed] hover:bg-[#d2ece1] text-[#0e4a38] font-bold text-[13px] inline-flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshingStock ? 'animate-spin' : ''}`} />
                <span>{isRefreshingStock ? 'Menyegarkan...' : 'Refresh Stok'}</span>
              </button>
            )}
          </div>
        )}

        {!isLoaded ? (
          <div className="bg-white border border-[#dde8e3] rounded-[14px] p-8 text-center text-[#6c7673]">
            Memuat data {STORE_INFO.name}...
          </div>
        ) : (
          <>
            {activeTab === 'catalog' && (
              <CatalogView
                items={items}
                transactions={transactions}
                cart={cart}
                startDate={startDate}
                endDate={endDate}
                role={session.role}
                onAddToCart={(id) => handleAddToCart(id, false)}
                onOpenQr={(it) => {
                  soundFx.play('tap');
                  setQrModalItem(it);
                }}
                onOpenCreateItem={() => {
                  setEditingItem(null);
                  setGearFormOpen(true);
                }}
                onOpenEditItem={(it) => {
                  setEditingItem(it);
                  setGearFormOpen(true);
                }}
                onToggleArchiveItem={(it) => setArchivingItem(it)}
              />
            )}

            {activeTab === 'pos' && (
              <PosCashierView
                items={activeItems}
                transactions={transactions}
                cart={cart}
                verifiedItemIds={verifiedCartItemIds}
                startDate={startDate}
                endDate={endDate}
                days={days}
                onAddToCart={handleAddToCart}
                onMarkItemQrVerified={handleMarkItemQrVerified}
                onChangeCartQty={handleChangeCartQty}
                onClearCart={handleClearCart}
                onCheckout={handleCheckout}
              />
            )}

            {activeTab === 'ai' && (
              <SmartPackageView
                items={activeItems}
                transactions={transactions}
                startDate={startDate}
                endDate={endDate}
                defaultDays={days}
                onApplyPackageToCart={handleApplyPackageToCart}
              />
            )}

            {activeTab === 'returns' && (
              <ReturnsView
                transactions={transactions}
                onOpenPickupModal={(tx, preverifiedQr) => {
                  setInitialPickupQr(preverifiedQr);
                  setPickupTx(tx);
                }}
                onOpenReturnModal={(tx, preverifiedQr) => {
                  setInitialReturnQr(preverifiedQr);
                  setReturnTx(tx);
                }}
                onOpenReceipt={(tx) => setReceiptTx(tx)}
                onGoToPos={() => setActiveTab('pos')}
              />
            )}

            {activeTab === 'history' && (
              <HistoryView
                transactions={transactions}
                role={session.role}
                onOpenReceipt={(tx) => setReceiptTx(tx)}
                onGoToPos={() => setActiveTab('pos')}
              />
            )}

            {activeTab === 'about' && <AboutView />}

            {activeTab === 'dashboard' && session.role === 'pemilik' && (
              <DashboardView
                items={items}
                transactions={transactions}
                onSwitchTab={(t) => setActiveTab(t)}
              />
            )}
          </>
        )}
      </main>

      {/* Modals */}
      <AccountModal
        isOpen={accountModalOpen}
        session={session}
        onClose={() => setAccountModalOpen(false)}
        onSessionUpdated={handleSessionUpdated}
      />
      <ReceiptModal transaction={receiptTx} onClose={() => setReceiptTx(null)} />
      <QrStickerModal item={qrModalItem} onClose={() => setQrModalItem(null)} />
      <GearFormModal
        isOpen={gearFormOpen}
        editingItem={editingItem}
        onClose={() => setGearFormOpen(false)}
        onSave={handleSaveGearItem}
      />
      <PickupVerificationModal
        transaction={pickupTx}
        initialVerifiedQr={initialPickupQr}
        onClose={() => {
          setPickupTx(null);
          setInitialPickupQr(undefined);
        }}
        onConfirmPickup={handleConfirmBookingPickup}
      />
      <ReturnSettlementModal
        transaction={returnTx}
        initialVerifiedQr={initialReturnQr}
        onClose={() => {
          setReturnTx(null);
          setInitialReturnQr(undefined);
        }}
        onConfirmReturn={handleConfirmReturn}
      />

      {/* Archive / Restore Confirmation Modal */}
      {archivingItem && (
        <div
          className="fixed inset-0 z-50 bg-[#0b2317]/60 grid place-items-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={
            archivingItem.isActive === false
              ? 'Konfirmasi Aktifkan Alat'
              : 'Konfirmasi Arsipkan Alat'
          }
        >
          <div className="w-full max-w-[390px] bg-white rounded-[16px] p-5 shadow-2xl">
            <h3 className="m-0 text-[17px] font-extrabold text-[#12261d]">
              {archivingItem.isActive === false
                ? 'Aktifkan Kembali Alat?'
                : 'Arsipkan Alat dari Katalog?'}
            </h3>
            <p className="text-[13.5px] text-[#6c7673] mt-2 mb-4 leading-relaxed">
              {archivingItem.isActive === false ? (
                <>
                  <strong className="text-[#12261d]">{archivingItem.name}</strong> (
                  <span className="font-mono-num">{archivingItem.qrCode}</span>) akan muncul kembali
                  di katalog sewa aktif.
                </>
              ) : (
                <>
                  <strong className="text-[#12261d]">{archivingItem.name}</strong> (
                  <span className="font-mono-num">{archivingItem.qrCode}</span>) akan disembunyikan
                  dari sewa baru tanpa menghapus riwayat transaksi sebelumnya.
                </>
              )}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setArchivingItem(null)}
                className="flex-1 py-2 px-3 rounded-[10px] border border-[#dde8e3] font-bold text-[#12261d] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmToggleArchiveItem()}
                className={`flex-1 py-2 px-3 rounded-[10px] text-white font-bold cursor-pointer hover:brightness-95 ${
                  archivingItem.isActive === false ? 'bg-[#2a7a5a]' : 'bg-[#b45309]'
                }`}
              >
                {archivingItem.isActive === false ? 'Ya, Aktifkan' : 'Ya, Arsipkan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 bottom-5 -translate-x-1/2 z-50 max-w-[calc(100vw-110px)] text-center bg-[#0e4a38] text-white px-4 py-2.5 rounded-[12px] text-[13px] font-semibold shadow-lg no-print"
        >
          {toastMsg}
        </div>
      )}

      {/* Sound FX Toggle */}
      <button
        type="button"
        onClick={() => {
          const next = !muted;
          soundFx.muted = next;
          setMuted(next);
          if (!next) soundFx.play('tap');
        }}
        title={muted ? 'Nyalakan efek suara' : 'Matikan efek suara'}
        aria-label={muted ? 'Nyalakan efek suara' : 'Matikan efek suara'}
        className="fixed right-3.5 bottom-3.5 z-40 w-9 h-9 rounded-full bg-white border border-[#dde8e3] text-[#0e4a38] grid place-items-center shadow-md hover:scale-105 transition cursor-pointer no-print"
      >
        {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
      </button>
    </div>
  );
}
