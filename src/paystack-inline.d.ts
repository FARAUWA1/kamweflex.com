declare module '@paystack/inline-js' {
  export interface PaystackSuccessResponse {
    id?: string | number;
    reference?: string;
    message?: string;
    status?: string;
    trans?: string;
    transaction?: string;
  }

  export interface PaystackLoadResponse {
    id?: string | number;
    accessCode?: string;
    customer?: Record<string, unknown>;
  }

  export interface PaystackErrorResponse {
    message?: string;
    type?: string;
  }

  export interface PaystackCallbacks {
    onSuccess?: (response: PaystackSuccessResponse) => void;
    onCancel?: () => void;
    onLoad?: (response: PaystackLoadResponse) => void;
    onError?: (error: PaystackErrorResponse) => void;
  }

  export interface PaystackTransactionOptions extends PaystackCallbacks {
    key: string;
    email: string;
    amount: number;
    currency?: string;
    ref?: string;
    reference?: string;
    firstName?: string;
    lastName?: string;
    phone?: string;
    channels?: string[];
    metadata?: Record<string, unknown>;
  }

  export default class PaystackPop {
    id?: string;
    newTransaction(options: PaystackTransactionOptions): unknown;
    resumeTransaction(accessCode: string, callbacks?: PaystackCallbacks): unknown;
    checkout(options: PaystackTransactionOptions): Promise<unknown>;
    cancelTransaction(tx: unknown): void;
  }
}
