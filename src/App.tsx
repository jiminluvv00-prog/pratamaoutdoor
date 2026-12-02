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
    const t = window.setTimeout(() => setToastMsg(''), 3800);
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
