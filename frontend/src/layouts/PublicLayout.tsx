import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  Globe,
  HelpCircle,
  LogOut,
  MapPin,
  Menu,
  Minus,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  Truck,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../app/AuthContext';
import { useCart } from '../app/CartContext';
import { useLanguage } from '../app/LanguageContext';
import { VERIFIED_BUSINESS_PROFILE } from '../config/business';
import { CATEGORY_DIVISIONS } from '../config/categories';
import { BrandLogo } from '../components/BrandLogo';
import { Button, Drawer, StateNotice } from '../components/ui/Primitives';

export function PublicLayout({ children }: { children: React.ReactNode }) {
  const { language, setLanguage, t } = useLanguage();
  const { user, logout } = useAuth();
  const {
    cart,
    mutating: cartMutating,
    drawerOpen: cartDrawerOpen,
    setDrawerOpen: setCartDrawerOpen,
    updateItem,
    removeItem,
  } = useCart();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [megaMenuOpen, setMegaMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [searchValue, setSearchValue] = useState('');

  const megaMenuRef = useRef<HTMLDivElement | null>(null);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setMobileMenuOpen(false);
    setMobileSearchOpen(false);
    setMegaMenuOpen(false);
    setAccountMenuOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const q = params.get('q') ?? '';
    setSearchValue(q);
  }, [location.search]);

  useEffect(() => {
    if (mobileSearchOpen) {
      mobileSearchInputRef.current?.focus();
    }
  }, [mobileSearchOpen]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setMegaMenuOpen(false);
        setAccountMenuOpen(false);
        setMobileMenuOpen(false);
        setMobileSearchOpen(false);
        setCartDrawerOpen(false);
      }
    }

    function handlePointerDown(e: MouseEvent) {
      const target = e.target as Node;
      if (megaMenuRef.current && !megaMenuRef.current.contains(target)) {
        setMegaMenuOpen(false);
      }
      if (accountMenuRef.current && !accountMenuRef.current.contains(target)) {
        setAccountMenuOpen(false);
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, []);

  const isCustomerOnly = Boolean(
    user && user.roles.length === 1 && user.roles[0] === 'customer',
  );
  const hasStaffRole = Boolean(user && !isCustomerOnly);

  const toggleLanguage = () => {
    setLanguage(language === 'en' ? 'bn' : 'en');
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchValue.trim();
    setMobileSearchOpen(false);
    setMobileMenuOpen(false);
    if (trimmed) {
      navigate(`/products?q=${encodeURIComponent(trimmed)}`);
    } else {
      navigate('/products');
    }
  };

  const navLinks = [
    { to: '/', label: t.nav.home, end: true },
    { to: '/products', label: t.nav.allProducts, end: false },
    { to: '/services', label: t.nav.services, end: false },
    { to: '/request-quote', label: t.nav.requestQuote, end: false },
    { to: '/about', label: t.nav.about, end: false },
    { to: '/contact', label: t.nav.contact, end: false },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] text-[#142B4A]">
      {/* Skip Navigation Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#F28C28] focus:text-white focus:font-semibold"
      >
        {language === 'bn' ? 'মূল বিষয়বস্তুতে যান' : 'Skip to main content'}
      </a>

      {/* Level 1: Top Information Bar */}
      <div className="bg-[#142B4A] text-white text-xs border-b border-white/10">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-x-5 text-slate-200 min-w-0">
            <a
              href={VERIFIED_BUSINESS_PROFILE.phoneHref}
              className="sm:hidden inline-flex items-center gap-1.5 text-white hover:text-[#F28C28] transition-colors font-semibold tabular-nums whitespace-nowrap"
            >
              <Phone className="w-3.5 h-3.5 text-[#F28C28] shrink-0" />
              <span>{t.phone}</span>
            </a>
            <span className="hidden sm:inline-flex items-center gap-1.5 truncate">
              <MapPin className="w-3.5 h-3.5 text-[#F28C28] shrink-0" />
              <span className="truncate">{t.location}</span>
            </span>
            <Link
              to="/delivery-information"
              className="hidden lg:inline-flex items-center gap-1.5 hover:text-[#F28C28] transition-colors whitespace-nowrap"
            >
              <Truck className="w-3.5 h-3.5 text-[#F28C28] shrink-0" />
              <span>{t.topBar.deliverySummary}</span>
            </Link>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
            <a
              href={VERIFIED_BUSINESS_PROFILE.phoneHref}
              className="hidden sm:inline-flex items-center gap-1.5 text-white hover:text-[#F28C28] transition-colors font-semibold tabular-nums whitespace-nowrap"
            >
              <Phone className="w-3.5 h-3.5 text-[#F28C28]" />
              <span>{t.phone}</span>
            </a>

            <Link
              to="/help"
              className="hidden md:inline-flex items-center gap-1 text-slate-200 hover:text-[#F28C28] transition-colors whitespace-nowrap"
            >
              <HelpCircle className="w-3.5 h-3.5 text-[#F28C28]" />
              <span>{t.topBar.helpSupport}</span>
            </Link>

            <button
              type="button"
              onClick={toggleLanguage}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 transition-colors cursor-pointer font-semibold whitespace-nowrap"
              aria-label={t.topBar.switchLangLabel}
            >
              <Globe className="w-3.5 h-3.5 text-[#F28C28]" />
              <span>{language === 'en' ? 'বাংলা' : 'EN'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Level 2 & 3: Main Brand Header + Search + Account/Cart + Navigation */}
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-2xs">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 sm:py-2.5 flex items-center justify-between gap-2 sm:gap-4">
          <Link
            to="/"
            aria-label="ColorLab Printers Home"
            className="min-w-0 flex-1 lg:flex-initial shrink"
          >
            <BrandLogo hideSubtitleOnMobile />
          </Link>

          {/* Desktop Product Search */}
          <form
            onSubmit={handleSearchSubmit}
            className="hidden lg:flex flex-1 max-w-md items-center rounded-lg border border-slate-300 bg-[#F7F8FA] focus-within:border-[#142B4A] focus-within:bg-white transition-colors"
            role="search"
          >
            <input
              type="search"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              placeholder={t.nav.searchPlaceholder}
              aria-label={t.nav.searchPlaceholder}
              className="w-full bg-transparent px-3.5 py-2 text-sm text-[#142B4A] placeholder:text-slate-500 focus:outline-none"
            />
            <button
              type="submit"
              className="min-w-[44px] min-h-[40px] inline-flex items-center justify-center px-3 text-[#142B4A] hover:text-[#F28C28] transition-colors cursor-pointer shrink-0"
              aria-label={t.nav.searchSubmit}
            >
              <Search className="w-4 h-4" />
            </button>
          </form>

          {/* Right Header Actions: Mobile Search Toggle, Desktop Account, Cart, Quote CTA, Mobile Menu Toggle */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* Mobile Search Toggle */}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setMobileSearchOpen((prev) => !prev);
              }}
              aria-expanded={mobileSearchOpen}
              aria-controls="mobile-header-search"
              aria-label={mobileSearchOpen ? t.nav.closeSearchLabel : t.nav.openSearchLabel}
              className={`lg:hidden w-11 h-11 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                mobileSearchOpen
                  ? 'border-[#142B4A] bg-[#142B4A] text-white'
                  : 'border-slate-200 text-[#142B4A] hover:bg-slate-50'
              }`}
            >
              {mobileSearchOpen ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" />}
            </button>

            {/* Auth-Aware Account Menu (Tablet/Desktop) */}
            <div className="hidden sm:block relative" ref={accountMenuRef}>
              {user ? (
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((prev) => !prev)}
                  aria-expanded={accountMenuOpen}
                  aria-haspopup="menu"
                  className="min-h-[44px] inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 hover:border-[#142B4A] text-sm font-semibold text-[#142B4A] cursor-pointer whitespace-nowrap"
                >
                  <User className="w-4 h-4 text-[#F28C28]" />
                  <span className="max-w-[120px] truncate">{user.fullName}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <Link
                    to="/login"
                    className="min-h-[44px] inline-flex items-center px-3 py-2 rounded-lg text-sm font-semibold text-[#142B4A] hover:bg-slate-100 transition-colors whitespace-nowrap"
                  >
                    {t.nav.signIn}
                  </Link>
                  <Link
                    to="/register"
                    className="min-h-[44px] inline-flex items-center px-3 py-2 rounded-lg border border-slate-300 hover:border-[#142B4A] text-sm font-semibold text-[#142B4A] transition-colors whitespace-nowrap"
                  >
                    {t.nav.register}
                  </Link>
                </div>
              )}

              {user && accountMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 rounded-xl bg-white border border-slate-200 shadow-xl py-1.5 z-50"
                >
                  <div className="px-4 py-2 border-b border-slate-100">
                    <div className="text-xs font-semibold text-[#142B4A] truncate">
                      {user.fullName}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">{user.email}</div>
                  </div>
                  <Link
                    to="/customer"
                    role="menuitem"
                    className="block px-4 py-2.5 text-sm text-[#142B4A] hover:bg-slate-50"
                  >
                    {t.nav.customerPortal}
                  </Link>
                  {hasStaffRole && (
                    <Link
                      to="/admin"
                      role="menuitem"
                      className="block px-4 py-2.5 text-sm text-[#142B4A] hover:bg-slate-50"
                    >
                      {t.nav.adminErp}
                    </Link>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      void logout();
                    }}
                    className="w-full text-left px-4 py-2.5 text-sm text-red-700 hover:bg-red-50 flex items-center gap-2 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>{t.nav.signOut}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Cart Button */}
            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              aria-label={t.nav.cartLabel}
              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg border border-slate-200 hover:border-[#142B4A] text-sm font-semibold text-[#142B4A] cursor-pointer whitespace-nowrap"
            >
              <ShoppingBag className="w-4 h-4 text-[#F28C28] shrink-0" />
              <span className="hidden md:inline">{t.nav.cartLabel}</span>
              <span className="tabular-nums text-xs font-bold px-1.5 py-0.5 rounded bg-[#FFF4E8] text-[#9A4A05]">
                {cart.itemCount}
              </span>
            </button>

            <Link
              to="/request-quote"
              className="hidden md:inline-flex items-center min-h-[44px] px-4 py-2 rounded-lg bg-[#F28C28] hover:bg-[#D97714] text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              {t.nav.requestQuote}
            </Link>

            <button
              type="button"
              onClick={() => {
                setMobileSearchOpen(false);
                setMobileMenuOpen((prev) => !prev);
              }}
              className="lg:hidden w-11 h-11 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-[#142B4A] hover:bg-slate-100 cursor-pointer"
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>

        {/* Accessible Collapsible Mobile Search Bar */}
        {mobileSearchOpen && (
          <div
            id="mobile-header-search"
            className="lg:hidden border-t border-slate-100 bg-[#F7F8FA] px-3 sm:px-6 py-2.5"
          >
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-2" role="search">
              <input
                ref={mobileSearchInputRef}
                type="search"
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                placeholder={t.nav.searchPlaceholder}
                aria-label={t.nav.searchPlaceholder}
                className="flex-1 min-w-0 min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#142B4A] placeholder:text-slate-500"
              />
              <Button type="submit" variant="secondary" size="md">
                {t.nav.searchSubmit}
              </Button>
            </form>
          </div>
        )}

        {/* Level 3: Primary Navigation + Accessible Categories Mega Menu */}
        <div className="hidden lg:block border-t border-slate-100 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-4">
            <nav aria-label="Main navigation" className="flex items-center gap-1 py-1.5">
              {/* Mega Menu Trigger */}
              <div className="relative" ref={megaMenuRef}>
                <button
                  type="button"
                  onClick={() => setMegaMenuOpen((prev) => !prev)}
                  aria-expanded={megaMenuOpen}
                  aria-controls="categories-mega-menu"
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    megaMenuOpen || location.pathname.startsWith('/categories')
                      ? 'bg-[#142B4A] text-white'
                      : 'text-[#142B4A] hover:bg-slate-100'
                  }`}
                >
                  <span>{t.nav.categories}</span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${megaMenuOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {megaMenuOpen && (
                  <div
                    id="categories-mega-menu"
                    className="absolute left-0 top-full mt-1.5 w-[760px] max-w-[92vw] rounded-2xl bg-white border border-slate-200 shadow-2xl p-6 z-50"
                  >
                    <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3 mb-4">
                      <div>
                        <div className="text-sm font-bold text-[#142B4A]">
                          {t.nav.megaMenuTitle}
                        </div>
                        <div className="text-xs text-slate-500">{t.nav.megaMenuSubtitle}</div>
                      </div>
                      <Link
                        to="/categories"
                        className="text-xs font-semibold text-[#D97714] hover:underline whitespace-nowrap"
                      >
                        {t.nav.viewAllCategories} →
                      </Link>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      {CATEGORY_DIVISIONS.map((division) => {
                        const title = language === 'bn' ? division.titleBn : division.titleEn;
                        const items = language === 'bn' ? division.itemsBn : division.itemsEn;
                        return (
                          <div
                            key={division.slug}
                            className="p-3 rounded-xl hover:bg-[#F7F8FA] transition-colors border border-transparent hover:border-slate-200"
                          >
                            <Link
                              to={`/categories/${division.slug}`}
                              className="font-bold text-sm text-[#142B4A] hover:text-[#D97714] block"
                            >
                              {title}
                            </Link>
                            <div className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-1 text-xs text-slate-600">
                              {items.map((item) => (
                                <Link
                                  key={item}
                                  to={`/products?category=${encodeURIComponent(division.slug)}&q=${encodeURIComponent(item)}`}
                                  className="hover:text-[#142B4A] hover:underline"
                                >
                                  {item}
                                </Link>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {navLinks.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `px-3.5 py-2 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#142B4A] text-white font-semibold'
                        : 'text-[#142B4A] hover:bg-slate-100'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>

            <div className="flex items-center gap-4 text-xs text-slate-600">
              <Link
                to="/customer"
                className="hover:text-[#142B4A] font-medium whitespace-nowrap"
              >
                {t.nav.orderTracking}
              </Link>
              <Link
                to="/artwork-guidelines"
                className="hover:text-[#142B4A] font-medium whitespace-nowrap"
              >
                {t.nav.artworkGuidelines}
              </Link>
            </div>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-4 max-h-[82vh] overflow-y-auto">
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-2" role="search">
              <input
                type="search"
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                placeholder={t.nav.searchPlaceholder}
                aria-label={t.nav.searchPlaceholder}
                className="flex-1 min-w-0 min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#142B4A]"
              />
              <Button type="submit" variant="secondary" size="md">
                {t.nav.searchSubmit}
              </Button>
            </form>

            <nav aria-label="Mobile navigation" className="space-y-1">
              <NavLink
                to="/categories"
                className={({ isActive }) =>
                  `min-h-[44px] flex items-center px-3 py-2.5 rounded-lg text-sm font-semibold ${
                    isActive ? 'bg-[#142B4A] text-white' : 'text-[#142B4A] hover:bg-slate-100'
                  }`
                }
              >
                {t.nav.categories}
              </NavLink>
              {navLinks.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `min-h-[44px] flex items-center px-3 py-2.5 rounded-lg text-sm font-medium ${
                      isActive ? 'bg-[#142B4A] text-white' : 'text-[#142B4A] hover:bg-slate-100'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              <Link
                to="/custom-printing"
                className="min-h-[44px] flex items-center px-3 py-2.5 rounded-lg text-sm font-medium text-[#142B4A] hover:bg-slate-100"
              >
                {t.nav.customPrinting}
              </Link>
              <Link
                to="/artwork-guidelines"
                className="min-h-[44px] flex items-center px-3 py-2.5 rounded-lg text-sm font-medium text-[#142B4A] hover:bg-slate-100"
              >
                {t.nav.artworkGuidelines}
              </Link>
              <Link
                to="/help"
                className="min-h-[44px] flex items-center px-3 py-2.5 rounded-lg text-sm font-medium text-[#142B4A] hover:bg-slate-100"
              >
                {t.nav.help}
              </Link>
            </nav>

            <div className="pt-3 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <MapPin className="w-3.5 h-3.5 text-[#F28C28] shrink-0" />
                  <span className="truncate">{t.location}</span>
                </span>
                <button
                  type="button"
                  onClick={toggleLanguage}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-md border border-slate-300 text-xs font-semibold text-[#142B4A] shrink-0 cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5 text-[#F28C28]" />
                  <span>{language === 'en' ? 'বাংলা' : 'EN'}</span>
                </button>
              </div>

              {user ? (
                <div className="space-y-1.5 pt-1">
                  <div className="px-3 py-2 rounded-lg bg-[#F7F8FA] text-xs">
                    <div className="font-semibold text-[#142B4A] truncate">{user.fullName}</div>
                    <div className="text-slate-500 truncate">{user.email}</div>
                  </div>
                  <Link
                    to="/customer"
                    className="min-h-[44px] flex items-center px-3 py-2 rounded-lg text-sm font-semibold text-[#142B4A] hover:bg-slate-100"
                  >
                    {t.nav.customerPortal}
                  </Link>
                  {hasStaffRole && (
                    <Link
                      to="/admin"
                      className="min-h-[44px] flex items-center px-3 py-2 rounded-lg text-sm font-semibold text-[#142B4A] hover:bg-slate-100"
                    >
                      {t.nav.adminErp}
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      void logout();
                    }}
                    className="w-full min-h-[44px] flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>{t.nav.signOut}</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to="/login"
                    className="min-h-[44px] inline-flex items-center justify-center px-4 py-2.5 rounded-lg border border-slate-300 text-sm font-semibold text-[#142B4A]"
                  >
                    {t.nav.signIn}
                  </Link>
                  <Link
                    to="/register"
                    className="min-h-[44px] inline-flex items-center justify-center px-4 py-2.5 rounded-lg bg-[#142B4A] text-white text-sm font-semibold"
                  >
                    {t.nav.register}
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main id="main-content" className="flex-1">
        {children}
      </main>

      {/* Live Shopping Cart Drawer */}
      <Drawer
        open={cartDrawerOpen}
        onClose={() => setCartDrawerOpen(false)}
        title={`${t.cartDrawer.title} (${cart.itemCount})`}
      >
        {cart.items.length === 0 ? (
          <div className="space-y-6">
            <StateNotice
              tone="empty"
              title={t.cartDrawer.emptyTitle}
              message={t.cartDrawer.emptyMessage}
            />
            <div className="grid grid-cols-1 gap-3">
              <Link
                to="/products"
                onClick={() => setCartDrawerOpen(false)}
                className="w-full min-h-[44px] inline-flex items-center justify-center px-5 py-3 rounded-lg bg-[#142B4A] hover:bg-[#0F213A] text-white text-sm font-semibold transition-colors"
              >
                {t.cartDrawer.browseProducts}
              </Link>
              <Link
                to="/request-quote"
                onClick={() => setCartDrawerOpen(false)}
                className="w-full min-h-[44px] inline-flex items-center justify-center px-5 py-3 rounded-lg bg-[#F28C28] hover:bg-[#D97714] text-white text-sm font-semibold transition-colors"
              >
                {t.cartDrawer.requestQuote}
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="divide-y divide-slate-100 max-h-[52vh] overflow-y-auto pr-1">
              {cart.items.map((item) => (
                <div key={item.id} className="py-3 space-y-2">
                  <div className="flex justify-between gap-2 text-sm">
                    <Link
                      to={`/products/${encodeURIComponent(item.productSlug)}`}
                      onClick={() => setCartDrawerOpen(false)}
                      className="font-bold text-[#142B4A] hover:text-[#D97714]"
                    >
                      {language === 'bn' ? item.productNameBn : item.productNameEn}
                    </Link>
                    <button
                      type="button"
                      disabled={cartMutating}
                      onClick={() => void removeItem(item.id)}
                      aria-label="Remove item"
                      className="text-slate-400 hover:text-red-700 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <div className="inline-flex items-center border border-slate-200 rounded">
                      <button
                        type="button"
                        disabled={cartMutating || item.quantity <= 1}
                        onClick={() => void updateItem(item.id, { quantity: Math.max(1, item.quantity - 50) })}
                        className="px-2 py-1 hover:bg-slate-100 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="px-2 font-semibold tabular-nums text-[#142B4A]">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={cartMutating}
                        onClick={() => void updateItem(item.id, { quantity: item.quantity + 50 })}
                        className="px-2 py-1 hover:bg-slate-100 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <span className="font-bold text-[#142B4A] tabular-nums">
                      ৳{item.lineTotal.toFixed(2)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-slate-200 pt-3 space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>{language === 'bn' ? 'সাবটোটাল' : 'Subtotal'}</span>
                <span className="tabular-nums">৳{cart.subtotalAmount.toFixed(2)}</span>
              </div>
              {cart.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700 text-xs font-medium">
                  <span>{language === 'bn' ? 'মোট ছাড়' : 'Discount'}</span>
                  <span className="tabular-nums">-৳{cart.discountAmount.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between font-extrabold text-[#142B4A] text-base pt-1">
                <span>{language === 'bn' ? 'আনুমানিক মোট' : 'Estimated Total'}</span>
                <span className="tabular-nums">৳{cart.totalAmount.toFixed(2)}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 pt-2">
              <Link
                to="/checkout"
                onClick={() => setCartDrawerOpen(false)}
                className="w-full min-h-[44px] inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#F28C28] hover:bg-[#D97714] text-white text-sm font-bold"
              >
                {language === 'bn' ? 'চেকআউট করুন' : 'Proceed to Checkout'}
              </Link>
              <Link
                to="/cart"
                onClick={() => setCartDrawerOpen(false)}
                className="w-full min-h-[44px] inline-flex items-center justify-center px-5 py-2.5 rounded-lg border border-[#142B4A] text-[#142B4A] hover:bg-[#F7F8FA] text-sm font-semibold"
              >
                {language === 'bn' ? 'পূর্ণ কার্ট ও কুপন দেখুন' : 'View Full Cart & Coupons'}
              </Link>
            </div>
          </div>
        )}
      </Drawer>

      {/* Comprehensive Commercial Footer */}
      <footer className="bg-[#142B4A] text-slate-200 mt-16 border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 sm:gap-10">
          {/* Brand Summary */}
          <div className="lg:col-span-4 space-y-4">
            <BrandLogo variant="light" />
            <p className="text-sm text-slate-300 leading-relaxed max-w-sm">{t.footer.summary}</p>
            <div className="text-xs text-slate-300 space-y-1.5 pt-1">
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[#F28C28] shrink-0 mt-0.5" />
                <span>{t.location}</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-[#F28C28] shrink-0" />
                <a
                  href={VERIFIED_BUSINESS_PROFILE.phoneHref}
                  className="hover:text-[#F28C28] font-semibold tabular-nums"
                >
                  {t.phone}
                </a>
              </div>
            </div>
            <div className="pt-2">
              <button
                type="button"
                onClick={toggleLanguage}
                className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 text-[#F28C28]" />
                <span>{language === 'en' ? 'বাংলায় দেখুন' : 'View in English'}</span>
              </button>
            </div>
          </div>

          {/* Column 2: 8 Printing Divisions */}
          <div className="lg:col-span-3">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider mb-4">
              {t.footer.categoriesCol}
            </h3>
            <ul className="space-y-2 text-sm text-slate-300">
              {CATEGORY_DIVISIONS.map((cat) => (
                <li key={cat.slug}>
                  <Link
                    to={`/categories/${cat.slug}`}
                    className="hover:text-[#F28C28] transition-colors"
                  >
                    {language === 'bn' ? cat.titleBn : cat.titleEn}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Company & Quick Links */}
          <div className="lg:col-span-2">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider mb-4">
              {t.footer.quickLinksCol}
            </h3>
            <ul className="space-y-2 text-sm text-slate-300">
              <li>
                <Link to="/products" className="hover:text-[#F28C28] transition-colors">
                  {t.nav.allProducts}
                </Link>
              </li>
              <li>
                <Link to="/services" className="hover:text-[#F28C28] transition-colors">
                  {t.nav.services}
                </Link>
              </li>
              <li>
                <Link to="/custom-printing" className="hover:text-[#F28C28] transition-colors">
                  {t.nav.customPrinting}
                </Link>
              </li>
              <li>
                <Link to="/request-quote" className="hover:text-[#F28C28] transition-colors">
                  {t.nav.requestQuote}
                </Link>
              </li>
              <li>
                <Link to="/how-it-works" className="hover:text-[#F28C28] transition-colors">
                  {t.nav.howItWorks}
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-[#F28C28] transition-colors">
                  {t.nav.about}
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-[#F28C28] transition-colors">
                  {t.nav.contact}
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Customer Support, Policies & Portals */}
          <div className="lg:col-span-3">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider mb-4">
              {t.footer.supportPoliciesCol}
            </h3>
            <ul className="space-y-2 text-sm text-slate-300">
              <li>
                <Link to="/help" className="hover:text-[#F28C28] transition-colors">
                  {t.nav.help}
                </Link>
              </li>
              <li>
                <Link to="/faq" className="hover:text-[#F28C28] transition-colors">
                  {t.nav.faq}
                </Link>
              </li>
              <li>
                <Link to="/artwork-guidelines" className="hover:text-[#F28C28] transition-colors">
                  {t.nav.artworkGuidelines}
                </Link>
              </li>
              <li>
                <Link to="/delivery-information" className="hover:text-[#F28C28] transition-colors">
                  {t.nav.deliveryInfo}
                </Link>
              </li>
              <li>
                <Link
                  to="/cancellation-refund-policy"
                  className="hover:text-[#F28C28] transition-colors"
                >
                  {t.nav.cancellationRefund}
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="hover:text-[#F28C28] transition-colors">
                  {t.nav.privacy}
                </Link>
              </li>
              <li>
                <Link to="/terms" className="hover:text-[#F28C28] transition-colors">
                  {t.nav.terms}
                </Link>
              </li>
              <li className="pt-2 border-t border-white/10 flex flex-wrap gap-3 text-xs">
                <Link to="/customer" className="text-slate-300 hover:text-[#F28C28]">
                  {t.nav.customerPortal}
                </Link>
                <span className="text-slate-500">·</span>
                <Link to="/admin" className="text-slate-300 hover:text-[#F28C28]">
                  {t.nav.adminErp}
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
            <span>{t.footer.copyright}</span>
            <span>{t.footer.currencyNote}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
