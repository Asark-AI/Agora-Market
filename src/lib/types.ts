
import type { LucideIcon } from "lucide-react";
import type { Unsubscribe, User as FirebaseUser } from "firebase/auth";

export type StatCard = {
  id: string;
  type: 'statCard';
  title: string;
  value: string;
  change: string;
  icon: LucideIcon;
};

export type SalesChart = {
  id: string;
  type: 'salesChart';
  title:string;
  data: {
    month: string;
    sales: number;
    revenue: number;
  }[];
};

export type RecentSales = {
  id:string;
  type: 'recentSales';
  title: string;
  data: {
    name: string;
    email: string;
    amount: string;
    avatar: string;
  }[];
};

export type Widget = StatCard | SalesChart | RecentSales;

export type BusinessType = 'store' | 'manufacturing';

export type BusinessConfig = {
  [key in BusinessType]: {
    name: string;
    widgets: Widget[];
  };
};

export type Specification = {
  name: string;
  value: string;
};

export type PricingPackage = {
  name: string; // e.g., Basic, Standard, Premium
  price: number;
  features: string;
};

export type ProductClick = {
  userId: string;
  timestamp: string;
};

export type ServiceProduct = {
  id: string;
  name: string;
  description: string;
  categoryId: string;
  sellerId: string;
  userId: string;
  regionId: string;
  status: 'active' | 'inactive' | 'draft' | 'scheduled';
  publishDate?: Date;
  price?: number;
  discountPrice?: number;
  images?: string[];
  videos?: string[];
  stock?: number;
  createdAt?: Date | string | null;
  
  // Service Specific Fields
  pricingType: 'flat' | 'hourly' | 'tiered';
  flatFee?: number;
  hourlyRate?: number;
  packages?: PricingPackage[];
  discount?: string;
  
  deliveryMethods: ('online' | 'in-person')[];
  deliveryOnlineDetails?: string; // e.g., Zoom, Google Meet
  deliveryInPersonDetails?: string; // e.g., Service area or address
  duration?: string; // e.g., 30 mins, 1 hour
  
  buyerRequirements?: string;
  
  coverImageUrl: string;
  galleryImageUrls?: string[];
  videoUrl?: string; // YouTube link or uploaded video url
  
  cancellationPolicy: 'flexible' | 'moderate' | 'strict';
  refundTerms?: string;
  
  views: number;
  favorites: number;
  specifications?: Specification[];
  clicks?: number;
  clickHistory?: ProductClick[];
  ratingAverage?: number;
  ratingCount?: number;
  ratingTotal?: number;
};

export type Product = {
  id: string;
  name: string;
  description: string | { english: string, french: string, spanish: string };
  price: number;
  costPrice?: number;
  discountPrice?: number;
  images: string[];
  videos: string[];
  productMedia?: ProductMedia[];
  categoryId: string;
  sellerId: string;
  userId: string; // For security rules
  regionId: string;
  stock: number;
  soldCount?: number;
  status: 'active' | 'inactive' | 'draft';
  barcode?: string;
  views: number;
  favorites: number;
  ratingAverage?: number;
  ratingCount?: number;
  ratingTotal?: number;
  specifications?: Specification[];
  clicks?: number;
  clickHistory?: ProductClick[];
  createdAt?: Date | string | null;
};

export type CatalogCartProduct = Pick<
  Product,
  | 'id'
  | 'name'
  | 'description'
  | 'price'
  | 'discountPrice'
  | 'images'
  | 'videos'
  | 'productMedia'
  | 'categoryId'
  | 'sellerId'
  | 'regionId'
  | 'stock'
  | 'status'
  | 'specifications'
  | 'views'
  | 'favorites'
  | 'ratingAverage'
  | 'ratingCount'
  | 'ratingTotal'
  | 'soldCount'
  | 'createdAt'
>;

export type ProductMedia = {
  type: 'image' | 'video';
  role: 'primary' | 'gallery' | 'product_demo';
  originalUrl: string;
  optimizedUrl?: string;
  playbackUrl?: string;
  thumbnailUrl?: string;
  width?: number;
  height?: number;
  duration?: number;
  originalName?: string;
};

export type SellerNotifications = {
    emailOnOrder: boolean;
    emailOnMessage: boolean;
    smsOnOrder: boolean;
    emailOnRepairUpdate: boolean;
    smsOnRepairUpdate: boolean;
};

export type FaqItem = {
    question: string;
    answer: string;
};

export type Seller = {
  id: string;
  userId: string;
  name: string;
  email: string;
  phone: string;
  whatsappNumber?: string;
  productCount?: number;
  createdAt?: Date | string | null;
  businessType: BusinessType;
  subscriptionPlan: 'basic' | 'premium' | 'enterprise';
  regionId: string;
  lastPaymentDate?: string | null;
  nextPaymentDate?: string | null;
  notifications: Partial<SellerNotifications>;
  description?: string;
  productCategoryIds?: string[];
  manufacturingCategoryIds?: string[];
  logoUrl?: string;
  storefrontBannerUrl?: string;
  isVerifiedArtisan?: boolean;
  shipsGlobally?: boolean;
  deliveryOptions?: ('buyer-pickup' | 'seller-delivery')[];
  paymentOptions?: ('cash' | 'card' | 'mobile_money')[];
  pickupLocation?: string;
  googleMapsUrl?: string;
  trustScore?: number;
  followerCount?: number;
  status: 'pending' | 'approved' | 'active' | 'suspended' | 'rejected' | 'deactivated' | 'draft';
  customization?: {
    layout?: 'grid' | 'list';
    themeColor?: string;
    font?: 'modern' | 'serif' | 'minimalist';
    socials?: {
        facebook: string;
        instagram: string;
        twitter: string;
        tiktok: string;
    },
    seo?: {
        title: string;
        description: string;
    },
    paymentGateway?: {
        provider?: 'paystack';
        publicKey?: string;
        testMode?: boolean;
    };
    features?: {
      reviews?: boolean;
      ratings?: boolean;
      contact?: boolean;
      contactMethods?: ('email' | 'phone' | 'whatsapp' | 'sms')[];
      customOrders?: boolean;
      wishlist?: boolean;
      socialShare?: boolean;
      relatedProducts?: boolean;
    };
    widgets?: {
      sizeChart?: boolean;
    };
    policies?: {
        aboutUs?: string;
        shippingPolicy?: string;
        returnPolicy?: string;
        faqs?: FaqItem[];
    }
  };
  aiAssistantConfig?: {
    enabled: boolean;
    instructions: string;
    faqs: { question: string; answer: string }[];
  };
};

export type User = {
    id: string;
    name: string;
    email: string;
    phone?: string;
    role: 'Owner' | 'Admin' | 'Manager' | 'Accountant' | 'Staff';
    firstName?: string;
    lastName?: string;
    emailVerified?: boolean;
    phoneVerified?: boolean;
    accountStatus?: 'active' | 'disabled' | 'pending';
    roles?: UserCapabilities;
  capabilities?: UserCapabilities;
};

export type CapabilityStatus = 'pending' | 'under_review' | 'changes_requested' | 'approved' | 'rejected' | 'suspended' | 'deactivated';

export type UserCapabilities = {
  buyer?: boolean;
  seller?: boolean;
  rider?: boolean;
  admin?: boolean;
};

export type SellerProfile = Seller & {
  approvalStatus?: CapabilityStatus;
};

export type RiderType = 'AGORA' | 'STORE';

export type RiderProfile = {
  id: string;
  userId: string;
  riderType: RiderType;
  storeId?: string;
  status: CapabilityStatus;
  isOnline: boolean;
  vehicleType?: 'motorcycle' | 'car' | 'van' | 'bicycle' | 'other';
  vehicleRegistration?: string;
  ratingAverage?: number;
  completedDeliveries?: number;
};

export type OrderStatus = 
  // General
  | 'pending' 
  | 'cancelled' 
  // Store
  | 'shipped' 
  | 'fulfilled'
  // Service
  | 'upcoming' 
  | 'completed' 
  // Repair
  | 'awaiting-quote'
  | 'in-progress'
  | 'awaiting-parts'
  | 'ready-for-pickup'
  | 'delivered';

export type OrderItem = {
  productId: string;
  quantity: number;
  price: number;
  productName?: string;
  image?: string;
  variant?: string;
};

export type Order = {
    id: string;
    buyerId: string;
    userId: string; // For security rules
    date: string;
    total: number;
    status: OrderStatus;
    items: OrderItem[];
    paymentMethod?: 'cash' | 'mobile_money' | 'card' | 'other' | 'paystack';
    transactionId?: string;
    createdAt?: Date | string | null;
    shipmentIds?: string[];
    paymentId?: string;
    paymentReference?: string;
    paymentStatus?: PaymentStatus;
    paymentAmountMinor?: number;
    paymentCurrency?: 'GHS';
    paymentProvider?: 'paystack' | 'other';
    paidAt?: string | null;
    payoutStatus?: PayoutStatus;
    fulfillmentStatus?: FulfillmentStatus;
    settlementStatus?: SettlementStatus;
    buyerProtectionStatus?: BuyerProtectionStatus;
    disputeStatus?: DisputeStatus;
    financialBreakdown?: {
      buyerPaidAmountMinor: number;
      sellerGrossAmountMinor: number;
      sellerCommissionAmountMinor: number | null;
      sellerNetAmountMinor: number | null;
      deliveryGrossAmountMinor: number;
      currency: 'GHS';
      settlementStatus: SettlementStatus;
    };
    pickup?: PickupLocation;
};

  export type PaymentStatus = 'PENDING' | 'PROCESSING' | 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'REFUNDED' | 'PARTIALLY_REFUNDED' | 'REVERSED';
  export type PayoutStatus = 'NOT_APPLICABLE' | 'PENDING' | 'HELD' | 'ELIGIBLE' | 'PROCESSING' | 'PAID' | 'FAILED' | 'REVERSED' | 'DISPUTED';
  export type FulfillmentStatus = 'PROCESSING' | 'READY_TO_SHIP' | 'SHIPPED' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'DELIVERY_FAILED' | 'RETURNED' | 'CANCELLED';
  export type SettlementStatus = 'PENDING' | 'ELIGIBLE' | 'ON_HOLD' | 'RELEASE_PROCESSING' | 'RELEASED' | 'PAYOUT_PROCESSING' | 'PAID_OUT' | 'REVERSED' | 'REFUNDED';
  export type BuyerProtectionStatus = 'NOT_STARTED' | 'ACTIVE' | 'EXPIRED' | 'DISPUTED';
  export type DisputeStatus = 'NONE' | 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED_BUYER' | 'RESOLVED_SELLER' | 'PARTIAL_RESOLUTION' | 'PARTIAL_REFUND' | 'CLOSED';

  export type Payment = {
    id: string;
    orderId: string;
    buyerId: string;
    reference: string;
    amountMinor: number;
    currency: 'GHS';
    status: PaymentStatus;
    provider: 'paystack';
    providerTransactionId?: string;
    channel?: string;
    paidAt?: string | null;
    createdAt: string;
    updatedAt: string;
    verificationStatus: 'UNVERIFIED' | 'VERIFIED' | 'MISMATCH' | 'REJECTED';
    webhookProcessed: boolean;
    refundedAmountMinor: number;
    failureReason?: string;
    orderCreationStatus?: 'PENDING' | 'CREATED' | 'REVIEW_REQUIRED';
    reviewReason?: string;
  };

  export type LedgerTransactionType = 'CUSTOMER_PAYMENT' | 'AGORA_COMMISSION' | 'DELIVERY_FEE' | 'SELLER_EARNING' | 'SELLER_PAYOUT' | 'REFUND' | 'PARTIAL_REFUND' | 'ADJUSTMENT' | 'CHARGEBACK' | 'TRANSFER_REVERSAL';
  export type LedgerDirection = 'CREDIT' | 'DEBIT';

  export type FinancialTransaction = {
    id: string;
    orderId?: string;
    paymentId?: string;
    sellerId?: string;
    buyerId?: string;
    type: LedgerTransactionType;
    amountMinor: number;
    currency: 'GHS';
    direction: LedgerDirection;
    status: 'PENDING' | 'POSTED' | 'REVERSED';
    reference: string;
    description: string;
    createdAt: string;
    updatedAt?: string;
    createdBy: string;
    idempotencyKey?: string;
    providerReference?: string;
    metadata?: Record<string, string | number | boolean | null>;
  };

  export type SellerPayout = {
    id: string;
    sellerId: string;
    orderId: string;
    amountMinor: number;
    pickup?: PickupLocation;
    status: PayoutStatus;
    recipientCode?: string;
    transferCode?: string;
    reference: string;
    reason?: string;
    initiatedAt?: string;
    completedAt?: string;
    failedAt?: string;
    createdAt: string;
    updatedAt: string;
    initiatedBy?: string;
  };

  export type PaymentAttempt = {
    id: string;
    orderId: string;
    paymentId: string;
    reference: string;
    status: PaymentStatus;
    amountMinor: number;
    currency: 'GHS';
    createdAt: string;
  };

  export type DeliveryProvider = 'AGORA' | 'STORE' | 'PARTNER' | 'PICKUP';

  export type DeliveryStatus =
    | 'CREATED'
    | 'ASSIGNED'
    | 'ACCEPTED'
    | 'PICKUP_STARTED'
    | 'PICKED_UP'
    | 'IN_TRANSIT'
    | 'OUT_FOR_DELIVERY'
    | 'ARRIVED'
    | 'DELIVERED'
    | 'FAILED'
    | 'CANCELLED'
    | 'RETURN_REQUESTED'
    | 'RETURNED';

  export type Shipment = {
    id: string;
    orderId: string;
    sellerId: string;
    itemIds: string[];
    status: DeliveryStatus;
    deliveryId?: string;
    pickup?: PickupLocation;
  };

  export type PickupLocation = {
    sellerName: string;
    address: string;
    regionId?: string;
    city?: string;
    area?: string;
    mapsUrl?: string;
    latitude?: number;
    longitude?: number;
    contactPhone?: string;
  };

  export type Delivery = {
    id: string;
    orderId: string;
    shipmentId: string;
    buyerId: string;
    sellerId: string;
    provider: DeliveryProvider;
    status: DeliveryStatus;
    riderId?: string;
    deliveryFee: number;
    pricingVersion: string;
    pickup?: PickupLocation;
    createdAt: string;
    updatedAt: string;
  };

  export type RiderAssignment = {
    id: string;
    deliveryId: string;
    riderId: string;
    status: 'OFFERED' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED';
    offeredAt: string;
    expiresAt: string;
  };

  export type DeliveryEvent = {
    id: string;
    deliveryId: string;
    type: string;
    status: DeliveryStatus;
    actorId: string;
    createdAt: string;
  };

  export type DeliveryAttempt = {
    id: string;
    deliveryId: string;
    attemptNumber: number;
    riderId: string;
    result: 'DELIVERED' | 'FAILED';
    notes?: string;
    createdAt: string;
  };

  export type DeliveryProof = {
    method: 'OTP' | 'PHOTO' | 'SIGNATURE';
    verifiedAt?: string;
    reference?: string;
  };

export type RepairUpdate = {
    id: string;
    date: string;
    update: string;
    photo?: string;
};

export type RepairRequest = {
    id: string;
    ticketNumber: string;
    buyerId: string;
    userId: string; // For security rules
    customerName: string;
    customerContact: string;
    customerEmail?: string;
    preferredContactMethod?: 'Phone' | 'Email' | 'WhatsApp';
    deviceType: string;
    brandModel: string;
    serialNumber?: string;
    photos?: string[];
    issueSummary: string;
    urgency: 'Normal' | 'High' | 'Emergency';
    warrantyStatus?: 'In Warranty' | 'Out of Warranty' | 'Unknown';
    status: OrderStatus;
    preferredDate?: string;
    locationType: 'Shop Drop-off' | 'On-site Visit';
    address?: string;
    updates?: RepairUpdate[];
    invoiceUrl?: string;
    quote?: number;
    createdAt?: Date | string | null;
};

export type Customer = {
    id: string;
    userId: string; // For security rules
    name: string;
    email: string;
    phone: string;
    avatar: string;
    lastOrderDate: string;
    totalOrders: number;
    totalSpent: number;
    regionId: string;
};

export type Supplier = {
    id: string;
    userId: string; // For security rules
    name: string;
    contactPerson: string;
    phone: string;
    email: string;
    totalSpent: number;
    purchaseOrderCount?: number;
};

export type NewSupplier = Omit<Supplier, 'id' | 'totalSpent' | 'userId' | 'purchaseOrderCount'>;

export type PurchaseOrderItem = {
    productId: string;
    productName: string;
    quantity: number;
    cost: number; // cost per item
};

export type PurchaseOrder = {
    id: string;
    supplierId: string;
    date: string; // ISO String
    totalCost: number;
    status: 'draft' | 'ordered' | 'received' | 'cancelled';
    items: PurchaseOrderItem[];
};

export type StockAdjustment = {
    id: string;
    productId: string;
    productName: string;
    date: string; // ISO String
    type: 'addition' | 'subtraction';
    quantity: number; // always positive
    reason: string;
    userId: string;
};

export type Category = {
  id: string;
  name: string;
  type: 'product' | 'service' | 'repair' | 'manufacturing';
  parent?: string;
};

export type Message = {
    id: string;
    customerId: string;
    text: string;
    timestamp: string; // ISO Date String
    senderId: string; // user.id or seller.id
    userId: string;
    read: boolean;
    createdAt?: Date | string;
};

export type Conversation = {
    id: string;
    customerId: string;
    customerName: string;
    customerAvatar: string;
    lastMessage: Message;
    messages: Message[];
    unreadCount: number;
};

export type CartItem = {
  product: Product | ServiceProduct;
  quantity: number;
};

export type Transaction = {
  id: string;
  date: string; // ISO String
  description: string;
  amount: number;
  status: 'Completed' | 'Pending' | 'Failed';
};

export type PayoutMethod = {
    id: string;
    type: 'bank' | 'mobile_money';
    accountName: string;
    accountNumber: string;
    bankName?: string;
    mobileMoneyProvider?: 'MTN' | 'Vodafone' | 'AirtelTigo';
    isDefault: boolean;
};

export type WithdrawalRequest = {
  id: string;
  sellerId: string;
  amount: number;
  payoutMethodId: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  requestedAt: string; // ISO string
  completedAt?: string; // ISO string
  transactionId?: string;
};

export interface AuthState {
  seller: Seller | null;
  user: User | null; // This will hold our custom user object
  firebaseUser: FirebaseUser | null; // This will hold the raw Firebase user
  sellerProducts: (Product | ServiceProduct)[];
  sellerOrders: Order[];
  sellerCustomers: Customer[];
  sellerSuppliers: Supplier[];
  sellerRepairRequests: RepairRequest[];
  sellerMessages: Message[];
  sellerPurchaseOrders: PurchaseOrder[];
  sellerStockAdjustments: StockAdjustment[];
  sellerPayoutMethods: PayoutMethod[];
  loading: boolean;
  initialized: boolean;
  authListenerStarted: boolean;
  
  // Auth methods
  signUp: (email: string, pass: string, name: string) => Promise<{ user: FirebaseUser; verificationEmailSent: boolean; verificationMethod: 'code' | null; verificationError?: string }>;
  logIn: (email: string, pass: string) => Promise<FirebaseUser>;
  signInWithGoogle: () => Promise<FirebaseUser>;
  sendPasswordReset: (email: string) => Promise<void>;
  logOut: () => Promise<void>;
  
  // Data methods
  setSeller: (seller: Seller | null) => void;
  addSeller: (sellerData: Omit<Seller, 'id'>, logoFile?: File) => Promise<Seller>;
  addProduct: (product: Omit<Product, 'id' | 'sellerId' | 'userId' | 'views' | 'favorites' | 'images' | 'videos'>, imageFiles?: FileList, videoFiles?: FileList) => Promise<{ id: string }>;
  updateProduct: (productId: string, updates: Partial<Product>) => Promise<void>;
  updateSeller: (sellerId: string, updates: Partial<Seller>) => Promise<void>;
  updateSellerProfile: (sellerId: string, updates: Partial<Seller>, logoFile?: File) => Promise<void>;
  addSupplier: (supplier: NewSupplier) => Promise<void>;
  deleteSeller: (sellerId: string) => Promise<void>;
  addRepairRequest: (sellerId: string, userId: string, requestData: any, photoFiles?: FileList) => Promise<void>;
  updateRepairRequest: (repairId: string, updates: Partial<RepairRequest>) => Promise<void>;
  addOrder: (sellerId: string, orderData: Omit<Order, 'id' | 'date' | 'status' | 'buyerId'>, customerDetails: { name: string, email: string, phone: string, regionId: string }) => Promise<void>;
  addWalkInOrder: (items: OrderItem[], total: number, customerId: string, paymentMethod: 'cash' | 'mobile_money' | 'card' | 'other') => Promise<string>;
  addPurchaseOrder: (po: Omit<PurchaseOrder, 'id'>) => void;
  followSeller: (sellerId: string) => Promise<boolean>;
  rateProduct: (sellerId: string, productId: string, rating: number, review?: string) => Promise<{ ratingAverage: number; ratingCount: number; ratingTotal: number }>;
  sendMessage: (customerId: string, text: string) => Promise<void>;
  addStockAdjustment: (adjustment: Omit<StockAdjustment, 'id' | 'date' | 'userId'>) => Promise<void>;
  addPayoutMethod: (method: Omit<PayoutMethod, 'id' | 'isDefault'>) => Promise<void>;
  removePayoutMethod: (methodId: string) => Promise<void>;
  setDefaultPayoutMethod: (methodId: string) => Promise<void>;
  requestWithdrawal: (amount: number, methodId: string) => Promise<string>;
}
