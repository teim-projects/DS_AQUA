import React, { useState, useEffect, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import Select from "react-select";
import { State, City } from "country-state-city";
import { RxCross2 } from "react-icons/rx";
import {
  MdDelete,
  MdAdd,
  MdCheckCircle,
  MdSave,
  MdInfoOutline
} from "react-icons/md";
import {
  Receipt,
  CreditCard,
  Briefcase,
  Wrench,
  ShieldAlert,
  UserCheck,
  Package,
  Plus,
  RefreshCw,
  Sparkles,
  Calendar,
  Layers,
  Repeat
} from "lucide-react";
import Swal from "sweetalert2";
import { getBaseApiUrl } from "../../utils/apiConfig";
import QuotationTermsSelector from "../terms_conditions/QuotationTermsSelector";

// Live Indian Currency Number to Words Converter
function numberToIndianWords(amount) {
  const num = Math.round(parseFloat(amount) || 0);
  if (num <= 0) return "Zero Rupees only";

  const a = [
    "", "One ", "Two ", "Three ", "Four ", "Five ", "Six ", "Seven ", "Eight ", "Nine ", "Ten ",
    "Eleven ", "Twelve ", "Thirteen ", "Fourteen ", "Fifteen ", "Sixteen ", "Seventeen ", "Eighteen ", "Nineteen "
  ];
  const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

  function inWords(n) {
    let str = "";
    if (n > 19) {
      str += b[Math.floor(n / 10)] + (n % 10 !== 0 ? " " + a[n % 10] : " ");
    } else {
      str += a[n];
    }
    return str;
  }

  let words = "";
  const crore = Math.floor(num / 10000000);
  let rem = num % 10000000;
  const lakh = Math.floor(rem / 100000);
  rem = rem % 100000;
  const thousand = Math.floor(rem / 1000);
  rem = rem % 1000;
  const hundred = Math.floor(rem / 100);
  rem = rem % 100;

  if (crore > 0) words += inWords(crore) + "Crore ";
  if (lakh > 0) words += inWords(lakh) + "Lakh ";
  if (thousand > 0) words += inWords(thousand) + "Thousand ";
  if (hundred > 0) words += inWords(hundred) + "Hundred ";
  if (rem > 0) words += (words !== "" ? "and " : "") + inWords(rem);

  return words.trim() + " Rupees only";
}

// Axios instance configured with token interceptor
const BASE_API = getBaseApiUrl();
const api = axios.create({
  baseURL: `${BASE_API.replace(/\/$/, "")}/`,
});

api.interceptors.request.use((config) => {
  const token =
    localStorage.getItem("access") ||
    localStorage.getItem("access_token") ||
    localStorage.getItem("token") ||
    localStorage.getItem("authToken");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default function AddInvoiceModal({
  isOpen,
  onClose,
  onSuccess,
  invoiceId = null,
  initialInvoice = null,
  initialProjectId = null,
}) {
  const isEdit = Boolean(invoiceId);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fetchingNumber, setFetchingNumber] = useState(false);

  // Document Classification: TAX_INVOICE vs PROFORMA
  const [documentType, setDocumentType] = useState(initialInvoice?.document_type || "TAX_INVOICE");

  // Source Type: PROJECT, AMC, SERVICE, DIRECT
  const [invoiceType, setInvoiceType] = useState("PROJECT");
  const [selectedProjectId, setSelectedProjectId] = useState(initialProjectId || "");
  const [selectedAmcKey, setSelectedAmcKey] = useState("");
  const [selectedAmcId, setSelectedAmcId] = useState("");
  const [availableCycles, setAvailableCycles] = useState([]);
  const [selectedCycleId, setSelectedCycleId] = useState("");
  const [selectedCycle, setSelectedCycle] = useState(null);
  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState("");

  // Detailed selected cards state for rich feedback
  const [activeAmcInfo, setActiveAmcInfo] = useState(null);
  const [activeProjectInfo, setActiveProjectInfo] = useState(null);
  const [activeServiceInfo, setActiveServiceInfo] = useState(null);

  // Masters
  const [projectsList, setProjectsList] = useState([]);
  const [amcList, setAmcList] = useState([]);
  const [servicesList, setServicesList] = useState([]);
  const [customersList, setCustomersList] = useState([]);
  const [billingDetailsList, setBillingDetailsList] = useState([]);
  const [availableProducts, setAvailableProducts] = useState([]);

  // Fixed DS Aqua Company Details
  const companyDetails = {
    company_name: "D S WATER TECH PVT LTD",
    company_address:
      "Manufacturing Plant: S No 156/5A, Belhekar Wasti, Manjari Bk, Hadapsar, Pune City, Maharashtra, India – 412307.\nCorporate Office: Office No. 216, 2nd Floor, Deccan Heights, Opp. KFC, Near PMT Bus Stop, Deccan, Above Joshi Wadewale, Pune – 411004.",
    company_phone: "+91 866-8274-241, +91 883-0373-068",
    company_email: "dswatertech1@gmail.com",
    company_gstin: "27AALCD8065C1ZJ",
    company_state: "27-Maharashtra"
  };

  // State & City helper lists
  const states = useMemo(() => State.getStatesOfCountry("IN"), []);

  // Invoice Meta
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [invoiceTime, setInvoiceTime] = useState(() => {
    const d = new Date();
    return d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
  });
  const [placeOfSupply, setPlaceOfSupply] = useState("27-Maharashtra");
  const [poNumber, setPoNumber] = useState("");
  const [poDate, setPoDate] = useState("");

  // Bill To Party (matching AddQuotation form fields)
  const [billToCompanyName, setBillToCompanyName] = useState("");
  const [billToContactPerson, setBillToContactPerson] = useState("");
  const [billToContact, setBillToContact] = useState("");
  const [billToEmail, setBillToEmail] = useState("");
  const [billToState, setBillToState] = useState("Maharashtra");
  const [billToCity, setBillToCity] = useState("Pune");
  const [billToAddress, setBillToAddress] = useState("");
  const [billToGstin, setBillToGstin] = useState("");
  const [billToPan, setBillToPan] = useState("");

  // Ship To Party
  const [shipToSameAsBillTo, setShipToSameAsBillTo] = useState(true);
  const [shipToCompanyName, setShipToCompanyName] = useState("");
  const [shipToContactPerson, setShipToContactPerson] = useState("");
  const [shipToContact, setShipToContact] = useState("");
  const [shipToEmail, setShipToEmail] = useState("");
  const [shipToState, setShipToState] = useState("Maharashtra");
  const [shipToCity, setShipToCity] = useState("Pune");
  const [shipToAddress, setShipToAddress] = useState("");
  const [shipToGstin, setShipToGstin] = useState("");

  // Cities filtered by selected states
  const billToCities = useMemo(() => {
    if (!billToState) return [];
    const matched = states.find(
      (s) =>
        s.name.toLowerCase() === billToState.toLowerCase() ||
        s.isoCode.toLowerCase() === billToState.toLowerCase() ||
        billToState.toLowerCase().includes(s.name.toLowerCase())
    );
    return matched ? City.getCitiesOfState("IN", matched.isoCode) : [];
  }, [billToState, states]);

  const shipToCities = useMemo(() => {
    if (!shipToState) return [];
    const matched = states.find(
      (s) =>
        s.name.toLowerCase() === shipToState.toLowerCase() ||
        s.isoCode.toLowerCase() === shipToState.toLowerCase() ||
        shipToState.toLowerCase().includes(s.name.toLowerCase())
    );
    return matched ? City.getCitiesOfState("IN", matched.isoCode) : [];
  }, [shipToState, states]);

  // Bank Account
  const [selectedBillingDetailId, setSelectedBillingDetailId] = useState("");
  const [bankName, setBankName] = useState("Icici Bank Limited, S. P. Pune");
  const [bankAccountNo, setBankAccountNo] = useState("645105006800");
  const [bankIfscCode, setBankIfscCode] = useState("ICIC0006451");
  const [bankAccountHolder, setBankAccountHolder] = useState("D S WATER TECH PVT LTD");
  const [bankBranch, setBankBranch] = useState("S. P. Pune");

  // Line Items
  const [items, setItems] = useState([
    {
      item_name: "D S AQUA ® INDUSTRIAL RO WATER PURIFICATION SYSTEM",
      description: "Complete water treatment & filtration unit",
      hsn_sac: "8421",
      quantity: 1,
      unit: "NOS",
      price_per_unit: 14500,
      discount_percent: 0,
      discount_amount: 0,
      gst_rate: 18,
      gst_amount: 2610,
      taxable_amount: 14500,
      total_amount: 17110,
    }
  ]);

  // Payment & Balances
  const [receivedAmount, setReceivedAmount] = useState(0);
  const [receivedEditedManually, setReceivedEditedManually] = useState(false);
  const [paymentMode, setPaymentMode] = useState("ICICI BANK");
  const [previousBalance, setPreviousBalance] = useState(0);
  const [currentBalance, setCurrentBalance] = useState(0);
  const [termsAndConditions, setTermsAndConditions] = useState("Thank you for doing business with us.");
  const [selectedTerms, setSelectedTerms] = useState([]);
  const [status, setStatus] = useState("PAID");

  // Function to fetch next invoice number
  const fetchNextInvoiceNumber = useCallback(async () => {
    setFetchingNumber(true);
    try {
      const res = await api.get("invoice/invoices/next-number/");
      if (res.data?.next_number) {
        setInvoiceNumber(String(res.data.next_number));
      }
    } catch (e) {
      console.warn("Could not fetch next number:", e);
      setInvoiceNumber((prev) => prev || "14");
    } finally {
      setFetchingNumber(false);
    }
  }, []);

  // Construct structured AMC options including renewed cycles
  const amcSelectOptions = useMemo(() => {
    const list = [];
    amcList.forEach((c) => {
      const custName = c.customer_details?.name || c.customer_details?.company_name || c.customer_name || "Customer";
      const prodName = c.product || "Water Treatment System";
      const cycles = Array.isArray(c.cycles) ? c.cycles : [];

      if (cycles.length === 0) {
        list.push({
          key: `${c.id}`,
          contractId: c.id,
          cycleId: null,
          contractCode: c.contract_id || `AMC-${c.id}`,
          custName,
          product: prodName,
          startDate: c.start_date || "",
          endDate: c.end_date || "",
          noOfVisits: c.no_of_visits || 4,
          frequency: c.service_frequency_display || c.service_frequency || "Quarterly",
          annualValue: parseFloat(c.annual_value || c.contract_amount || 0),
          cycleNumber: 1,
          cycleLabel: "Initial Contract",
          status: c.status || "active",
          isRenewal: false,
          displayLabel: `${c.contract_id || `AMC-${c.id}`} • ${custName} — ${prodName} (${c.start_date || ""} to ${c.end_date || ""} • ${c.no_of_visits || 4} Visits)`
        });
      } else {
        cycles.forEach((cyc) => {
          const isRenewal = cyc.cycle_number > 1;
          const cycleLabel = isRenewal ? `Renewal Cycle #${cyc.cycle_number}` : `Initial Cycle #${cyc.cycle_number}`;
          const statusBadge = cyc.status ? `[${cyc.status.toUpperCase()}]` : "";
          list.push({
            key: `${c.id}__${cyc.id}`,
            contractId: c.id,
            cycleId: cyc.id,
            contractCode: c.contract_id || `AMC-${c.id}`,
            custName,
            product: prodName,
            startDate: cyc.start_date || c.start_date || "",
            endDate: cyc.end_date || c.end_date || "",
            noOfVisits: cyc.no_of_visits || c.no_of_visits || 4,
            frequency: cyc.service_frequency_display || cyc.service_frequency || c.service_frequency || "Quarterly",
            annualValue: parseFloat(cyc.annual_value || c.annual_value || 0),
            cycleNumber: cyc.cycle_number,
            cycleLabel,
            status: cyc.status || c.status,
            isRenewal,
            displayLabel: `${c.contract_id || `AMC-${c.id}`} ${statusBadge} ${cycleLabel} • ${custName} — ${prodName} (${cyc.start_date || ""} to ${cyc.end_date || ""} • ${cyc.no_of_visits || 4} Visits)`
          });
        });
      }
    });
    return list;
  }, [amcList]);

  // Fetch initial masters and next invoice number
  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;

    // 1. Fetch next invoice number if creating new invoice
    if (!isEdit && !initialInvoice) {
      fetchNextInvoiceNumber();
    }

    // 2. Projects
    api.get("lead/projects/?limit=1000")
      .then((res) => {
        if (!isMounted) return;
        const list = Array.isArray(res.data) ? res.data : res.data?.results || [];
        setProjectsList(list);
      })
      .catch((e) => console.warn("Projects fetch error:", e));

    // 3. AMC Contracts (with cycles & renewal details)
    api.get("lead/amc/contracts/?limit=1000")
      .then((res) => {
        if (!isMounted) return;
        const list = Array.isArray(res.data) ? res.data : res.data?.results || [];
        setAmcList(list);
      })
      .catch(() => {
        api.get("amc/contracts/?limit=1000")
          .then((r2) => {
            if (!isMounted) return;
            const l2 = Array.isArray(r2.data) ? r2.data : r2.data?.results || [];
            setAmcList(l2);
          })
          .catch((err) => console.warn("AMC fetch error:", err));
      });

    // 4. Services (single services & scheduled/breakdown visits)
    Promise.allSettled([
      api.get("amc/services/?limit=1000"),
      api.get("amc/visits/?limit=1000"),
    ]).then(([srvRes, visRes]) => {
      if (!isMounted) return;
      const singleList =
        srvRes.status === "fulfilled"
          ? Array.isArray(srvRes.value.data) ? srvRes.value.data : srvRes.value.data?.results || []
          : [];
      const visitList =
        visRes.status === "fulfilled"
          ? Array.isArray(visRes.value.data) ? visRes.value.data : visRes.value.data?.results || []
          : [];

      const combined = [
        ...singleList.map((s) => ({
          ...s,
          is_visit: false,
          display_label: `${s.service_number || `SRV-${s.id}`} • ${s.customer_details?.name || s.customer_name || 'Customer'} — ${s.equipment || s.description || 'Single Service'}`,
        })),
        ...visitList.map((v) => ({
          ...v,
          is_visit: true,
          display_label: `${v.visit_number || `VIS-${v.id}`} • ${v.customer_details?.name || 'Customer'} — ${v.equipment || 'Equipment'} (${v.status_display || 'Visit'})`,
        })),
      ];
      setServicesList(combined);
    });

    // 5. Customers
    api.get("lead/customer/?limit=1000")
      .then((res) => {
        if (!isMounted) return;
        const list = Array.isArray(res.data) ? res.data : res.data?.results || [];
        setCustomersList(list);
      })
      .catch((e) => console.warn("Customer fetch error:", e));

    // 6. Billing Details (Company Banks)
    api.get("quotation/billing-details/")
      .then((res) => {
        if (!isMounted) return;
        const list = Array.isArray(res.data) ? res.data : res.data?.results || [];
        setBillingDetailsList(list);
        if (list.length > 0 && !selectedBillingDetailId) {
          const def = list.find((b) => b.is_default) || list[0];
          setSelectedBillingDetailId(def.id);
          setBankName(def.bank_name || "Icici Bank Limited, S. P. Pune");
          setBankAccountNo(def.account_number || "645105006800");
          setBankIfscCode(def.ifsc_code || "ICIC0006451");
          setBankAccountHolder(def.account_holder_name || "D S WATER TECH PVT LTD");
          setBankBranch(def.branch_name || "S. P. Pune");
        }
      })
      .catch((e) => console.warn("Billing details error:", e));

    // 7. Products catalog
    api.get("product/products/?limit=1000")
      .then((res) => {
        if (!isMounted) return;
        const list = Array.isArray(res.data) ? res.data : res.data?.results || [];
        setAvailableProducts(list);
      })
      .catch((e) => console.warn("Products error:", e));

    return () => {
      isMounted = false;
    };
  }, [isOpen, isEdit, fetchNextInvoiceNumber]);

  // Load existing invoice data if editing or initial passed
  useEffect(() => {
    if (!isOpen) return;

    if (isEdit && invoiceId) {
      setLoading(true);
      api.get(`invoice/invoices/${invoiceId}/`)
        .then((res) => {
          const data = res.data;
          setInvoiceType(data.invoice_type || "PROJECT");
          setSelectedProjectId(data.project || "");
          setSelectedAmcId(data.amc_contract || "");
          setSelectedServiceId(data.service || "");
          setSelectedCustomerId(data.customer || "");

          setInvoiceNumber(data.invoice_number || "");
          setInvoiceDate(data.invoice_date || new Date().toISOString().split("T")[0]);
          setInvoiceTime(data.invoice_time || "11:00 AM");
          setPlaceOfSupply(data.place_of_supply || "27-Maharashtra");
          setPoNumber(data.po_number || "");
          setPoDate(data.po_date || "");

          // Document Type
          setDocumentType(data.document_type || "TAX_INVOICE");

          // Bill To
          setBillToCompanyName(data.bill_to_name || "");
          setBillToContact(data.bill_to_contact || "");
          setBillToGstin(data.bill_to_gstin || "");
          setBillToState(data.bill_to_state || "Maharashtra");
          setBillToAddress(data.bill_to_address || "");

          // Ship To
          setShipToCompanyName(data.ship_to_name || data.bill_to_name || "");
          setShipToContact(data.ship_to_contact || data.bill_to_contact || "");
          setShipToGstin(data.ship_to_gstin || data.bill_to_gstin || "");
          setShipToState(data.ship_to_state || data.bill_to_state || "Maharashtra");
          setShipToAddress(data.ship_to_address || data.bill_to_address || "");
          setShipToSameAsBillTo(data.ship_to_address === data.bill_to_address);

          // Bank
          setSelectedBillingDetailId(data.billing_detail || "");
          setBankName(data.bank_name || "");
          setBankAccountNo(data.bank_account_no || "");
          setBankIfscCode(data.bank_ifsc || "");
          setBankAccountHolder(data.account_holder_name || "");

          // Financials
          setReceivedAmount(parseFloat(data.received_amount) || 0);
          setPaymentMode(data.payment_mode || "ICICI BANK");
          setPreviousBalance(parseFloat(data.previous_balance) || 0);
          setCurrentBalance(parseFloat(data.current_balance) || 0);
          setTermsAndConditions(data.terms_conditions || "Thank you for doing business with us.");
          setSelectedTerms(Array.isArray(data.terms_and_conditions) ? data.terms_and_conditions : []);
          setStatus(data.status || "PAID");

          // Items
          if (data.items && data.items.length > 0) {
            setItems(
              data.items.map((it) => ({
                id: it.id,
                item_name: it.item_name || "",
                description: it.description || "",
                hsn_sac: it.hsn_sac || "8421",
                quantity: parseFloat(it.quantity) || 1,
                unit: it.unit || "NOS",
                price_per_unit: parseFloat(it.price_per_unit) || 0,
                discount_percent: parseFloat(it.discount_percent) || 0,
                discount_amount: parseFloat(it.discount_amount) || 0,
                gst_rate: (() => {
                  const parsed = parseFloat(it.gst_rate ?? it.gst_percent);
                  return Number.isFinite(parsed) ? parsed : 18;
                })(),
                gst_amount: parseFloat(it.gst_amount) || 0,
                taxable_amount: parseFloat(it.taxable_amount) || 0,
                total_amount: parseFloat(it.total_amount) || 0,
              }))
            );
          }
        })
        .catch((err) => {
          console.error("Invoice fetch error:", err);
          Swal.fire({ icon: "error", title: "Error", text: "Failed to load invoice details" });
        })
        .finally(() => setLoading(false));
    } else if (initialInvoice) {
      setDocumentType(initialInvoice.document_type || "TAX_INVOICE");
      setInvoiceType(initialInvoice.invoice_type || "PROJECT");
      setBillToCompanyName(initialInvoice.bill_to_name || "");
      setBillToAddress(initialInvoice.bill_to_address || "");
      setBillToContact(initialInvoice.bill_to_contact || "");
      setBillToGstin(initialInvoice.bill_to_gstin || "");
      if (initialInvoice.items) setItems(initialInvoice.items);
      if (Array.isArray(initialInvoice.terms_and_conditions)) {
        setSelectedTerms(initialInvoice.terms_and_conditions);
      }
    }
  }, [isOpen, isEdit, invoiceId, initialInvoice]);

  // Keep Ship To synced when "Same as Bill To" is checked
  useEffect(() => {
    if (shipToSameAsBillTo) {
      setShipToCompanyName(billToCompanyName);
      setShipToContactPerson(billToContactPerson);
      setShipToContact(billToContact);
      setShipToEmail(billToEmail);
      setShipToState(billToState);
      setShipToCity(billToCity);
      setShipToAddress(billToAddress);
      setShipToGstin(billToGstin);
    }
  }, [
    shipToSameAsBillTo,
    billToCompanyName,
    billToContactPerson,
    billToContact,
    billToEmail,
    billToState,
    billToCity,
    billToAddress,
    billToGstin
  ]);

  // Handle Bank Change
  const handleBankChange = (bankId) => {
    setSelectedBillingDetailId(bankId);
    const selected = billingDetailsList.find((b) => String(b.id) === String(bankId));
    if (selected) {
      setBankName(selected.bank_name || "");
      setBankAccountNo(selected.account_number || "");
      setBankIfscCode(selected.ifsc_code || "");
      setBankAccountHolder(selected.account_holder_name || "D S WATER TECH PVT LTD");
      setBankBranch(selected.branch_name || "");
    }
  };

  // AUTO-POPULATION: Project Selection
  const handleProjectSelect = (projId) => {
    setSelectedProjectId(projId);
    if (!projId) {
      setActiveProjectInfo(null);
      return;
    }

    const proj = projectsList.find((p) => String(p.id) === String(projId));
    if (!proj) return;

    const cust = proj.customer_details || {};
    const company = cust.name || cust.company_name || proj.customer_name || "";
    const contactPerson = cust.contact_person || "";
    const contact = cust.contact_number || cust.phone || cust.mobile_number || "";
    const email = cust.email || "";
    const gstin = cust.gst_number || cust.gstin || "";
    const pan = cust.pan_number || "";
    const state = cust.state || "Maharashtra";
    const city = cust.city || "";
    const address = cust.billing_address || cust.address || "";

    setBillToCompanyName(company ? `M/S. ${company.toUpperCase()}` : "");
    setBillToContactPerson(contactPerson);
    setBillToContact(contact);
    setBillToEmail(email);
    setBillToGstin(gstin);
    setBillToPan(pan);
    setBillToState(state);
    setBillToCity(city);
    setBillToAddress(address);

    const placeSupply = state.toLowerCase().includes("maharashtra") ? "27-Maharashtra" : state;
    setPlaceOfSupply(placeSupply);

    if (cust.id) setSelectedCustomerId(cust.id);
    if (proj.project_code) setPoNumber(proj.project_code);

    // Extract product(s) robustly from string, array of strings, or array of objects
    let raw = proj.product;
    if (!raw && cust.product_purchased) raw = cust.product_purchased;

    let parsed = [];
    if (typeof raw === "string") {
      const trimmed = raw.trim();
      if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
        try {
          parsed = JSON.parse(trimmed.replace(/'/g, '"'));
        } catch (e) {
          parsed = [trimmed.replace(/[\[\]'"]/g, "").trim()];
        }
      } else if (trimmed) {
        parsed = [trimmed];
      }
    } else if (Array.isArray(raw)) {
      parsed = raw;
    }

    const prodItems = [];
    parsed.forEach((item) => {
      let name = "";
      let rate = parseFloat(proj.project_value) || 14500;
      let qty = 1;

      if (typeof item === "string" && item.trim()) {
        name = item.trim();
      } else if (typeof item === "object" && item !== null) {
        name = item.product || item.product_name || item.name || "";
        if (item.value || item.price || item.unit_price) {
          rate = parseFloat(item.value || item.price || item.unit_price) || rate;
        }
        if (item.quantity || item.qty) {
          qty = parseFloat(item.quantity || item.qty) || 1;
        }
      }

      if (name) {
        if (parsed.length > 1 && !item.value && !item.price) {
          rate = Math.round((parseFloat(proj.project_value) || 14500) / parsed.length);
        }
        const fullName = name.toUpperCase().includes("D S AQUA") ? name : `D S AQUA ® ${name.toUpperCase()}`;
        const taxable = rate * qty;
        const gstAmt = parseFloat(((taxable * 18) / 100).toFixed(2));
        prodItems.push({
          item_name: fullName,
          description: `Project Code: ${proj.project_code || 'PRJ-' + proj.id}`,
          hsn_sac: "8421",
          quantity: qty,
          unit: "NOS",
          price_per_unit: rate,
          discount_percent: 0,
          discount_amount: 0,
          gst_rate: 18,
          gst_amount: gstAmt,
          taxable_amount: taxable,
          total_amount: parseFloat((taxable + gstAmt).toFixed(2)),
        });
      }
    });

    if (prodItems.length === 0) {
      const val = parseFloat(proj.project_value) || 14500;
      const taxable = val;
      const gstAmt = parseFloat(((taxable * 18) / 100).toFixed(2));
      prodItems.push({
        item_name: "D S AQUA ® INDUSTRIAL RO WATER TREATMENT PLANT",
        description: `Project Code: ${proj.project_code || 'PRJ-' + proj.id}`,
        hsn_sac: "8421",
        quantity: 1,
        unit: "NOS",
        price_per_unit: val,
        discount_percent: 0,
        discount_amount: 0,
        gst_rate: 18,
        gst_amount: gstAmt,
        taxable_amount: taxable,
        total_amount: parseFloat((taxable + gstAmt).toFixed(2)),
      });
    }

    setItems(prodItems);
    setActiveProjectInfo({
      projectCode: proj.project_code || `PRJ-${proj.id}`,
      product: prodItems.map((p) => p.item_name).join(", "),
      projectValue: proj.project_value,
      stage: proj.project_stage_display || proj.project_stage || "In Progress"
    });
  };

  // Helper: Apply selected AMC Cycle details to Invoice lines, dates & totals
  const applyCycleData = (amc, cycle) => {
    setSelectedCycleId(String(cycle.id));
    setSelectedCycle(cycle);

    const isRen = cycle.cycle_number > 1;
    const cNum = cycle.cycle_number;
    const visits = cycle.no_of_visits || 4;
    const freq = cycle.service_frequency_display || cycle.service_frequency || amc.service_frequency || "Quarterly";
    const cycleLabel = isRen ? `Renewal Cycle #${cNum}` : "Initial Term";
    const val = parseFloat(cycle.annual_value || amc.annual_value || 25000);
    const taxable = val;
    const gstAmt = parseFloat(((taxable * 18) / 100).toFixed(2));
    const total = parseFloat((taxable + gstAmt).toFixed(2));
    const cCode = amc.contract_id || `AMC-${amc.id}`;

    if (isRen) {
      setPoNumber(`${cCode} (Cycle #${cNum})`);
    } else {
      setPoNumber(cCode);
    }
    if (cycle.start_date) setPoDate(cycle.start_date);

    const prodTitle = (amc.product || "Water Purifier").toUpperCase().includes("D S AQUA")
      ? amc.product
      : `D S AQUA ® ${(amc.product || "Water Purifier").toUpperCase()}`;

    setItems([
      {
        item_name: `ANNUAL MAINTENANCE CONTRACT - ${prodTitle}`,
        description: `Contract ID: ${cCode} (${cycleLabel}) | Product: ${amc.product || "Water Purifier"} | Period: ${cycle.start_date || ""} to ${cycle.end_date || ""} | Frequency: ${freq} | Total Visits: ${visits} Visits`,
        hsn_sac: "9987",
        quantity: 1,
        unit: "YR",
        price_per_unit: val,
        discount_percent: 0,
        discount_amount: 0,
        gst_rate: 18,
        gst_amount: gstAmt,
        taxable_amount: taxable,
        total_amount: total,
      }
    ]);

    setActiveAmcInfo({
      contractCode: cCode,
      product: amc.product || "Water Purifier",
      cycleLabel,
      cycleNumber: cNum,
      isRenewal: isRen,
      startDate: cycle.start_date,
      endDate: cycle.end_date,
      annualValue: val,
      noOfVisits: visits,
      frequency: freq,
      status: cycle.status || amc.status || "active",
    });
  };

  // AUTO-POPULATION: AMC Contract Selection
  const handleAmcContractSelect = (amcId) => {
    setSelectedAmcId(amcId);
    setSelectedCycleId("");
    setSelectedCycle(null);
    if (!amcId) {
      setActiveAmcInfo(null);
      setAvailableCycles([]);
      return;
    }

    const amc = amcList.find((c) => String(c.id) === String(amcId));
    if (!amc) return;

    const cust = amc.customer_details || {};
    const company = cust.name || cust.company_name || amc.customer_name || "";
    const contactPerson = cust.contact_person || "";
    const contact = cust.contact_number || cust.phone || "";
    const email = cust.email || "";
    const gstin = cust.gst_number || "";
    const pan = cust.pan_number || "";
    const state = cust.state || "Maharashtra";
    const city = cust.city || "";
    const address = cust.billing_address || cust.address || "";

    setBillToCompanyName(company ? `M/S. ${company.toUpperCase()}` : "");
    setBillToContactPerson(contactPerson);
    setBillToContact(contact);
    setBillToEmail(email);
    setBillToGstin(gstin);
    setBillToPan(pan);
    setBillToState(state);
    setBillToCity(city);
    setBillToAddress(address);

    const placeSupply = state.toLowerCase().includes("maharashtra") ? "27-Maharashtra" : state;
    setPlaceOfSupply(placeSupply);

    const siteAddr = amc.site_address || address;
    if (shipToSameAsBillTo) {
      setShipToAddress(siteAddr);
    }

    if (cust.id) setSelectedCustomerId(cust.id);

    // Extract cycles sorted
    const rawCycles = Array.isArray(amc.cycles) ? amc.cycles : [];
    const cycles = [...rawCycles].sort((a, b) => (a.cycle_number || 0) - (b.cycle_number || 0));
    setAvailableCycles(cycles);

    if (cycles.length > 0) {
      const targetCycle = cycles.find((c) => c.status === "active") || cycles[cycles.length - 1];
      applyCycleData(amc, targetCycle);
    } else {
      const cCode = amc.contract_id || `AMC-${amc.id}`;
      setPoNumber(cCode);
      if (amc.start_date) setPoDate(amc.start_date);
      const val = parseFloat(amc.annual_value || 25000);
      const taxable = val;
      const gstAmt = parseFloat(((taxable * 18) / 100).toFixed(2));
      const total = parseFloat((taxable + gstAmt).toFixed(2));
      const prodTitle = (amc.product || "Water Purifier").toUpperCase().includes("D S AQUA")
        ? amc.product
        : `D S AQUA ® ${(amc.product || "Water Purifier").toUpperCase()}`;
      setItems([
        {
          item_name: `ANNUAL MAINTENANCE CONTRACT - ${prodTitle}`,
          description: `Contract ID: ${cCode} | Product: ${amc.product || "Water Purifier"} | Period: ${amc.start_date || ""} to ${amc.end_date || ""} | Frequency: ${amc.service_frequency || "Quarterly"} | Total Visits: ${amc.no_of_visits || 4} Visits`,
          hsn_sac: "9987",
          quantity: 1,
          unit: "YR",
          price_per_unit: val,
          discount_percent: 0,
          discount_amount: 0,
          gst_rate: 18,
          gst_amount: gstAmt,
          taxable_amount: taxable,
          total_amount: total,
        }
      ]);
      setActiveAmcInfo({
        contractCode: cCode,
        product: amc.product || "Water Purifier",
        cycleLabel: "Initial Term",
        cycleNumber: 1,
        isRenewal: false,
        startDate: amc.start_date,
        endDate: amc.end_date,
        annualValue: val,
        noOfVisits: amc.no_of_visits || 4,
        frequency: amc.service_frequency || "Quarterly",
        status: amc.status || "active",
      });
    }
  };

  // Handler: When user selects a different Contract / Renewal Cycle
  const handleCycleSelect = (cycleId) => {
    setSelectedCycleId(cycleId);
    if (!cycleId) {
      setSelectedCycle(null);
      return;
    }
    const amc = amcList.find((c) => String(c.id) === String(selectedAmcId));
    const cyc = availableCycles.find((c) => String(c.id) === String(cycleId));
    if (amc && cyc) {
      applyCycleData(amc, cyc);
    }
  };

  // AUTO-POPULATION: Service Selection (with equipment/product details)
  const handleServiceSelect = (srvId) => {
    setSelectedServiceId(srvId);
    if (!srvId) {
      setActiveServiceInfo(null);
      return;
    }

    const srv = servicesList.find((s) => String(s.id) === String(srvId));
    if (!srv) return;

    const cust = srv.customer_details || {};
    const company = cust.name || cust.company_name || srv.customer_name || "";
    const contactPerson = cust.contact_person || srv.contact_person || "";
    const contact = cust.contact_number || cust.phone || srv.contact_phone || "";
    const email = cust.email || "";
    const gstin = cust.gst_number || "";
    const pan = cust.pan_number || "";
    const state = cust.state || "Maharashtra";
    const city = cust.city || "";
    const address = cust.billing_address || cust.address || srv.visit_address || "";

    setBillToCompanyName(company ? `M/S. ${company.toUpperCase()}` : "");
    setBillToContactPerson(contactPerson);
    setBillToContact(contact);
    setBillToEmail(email);
    setBillToGstin(gstin);
    setBillToPan(pan);
    setBillToState(state);
    setBillToCity(city);
    setBillToAddress(address);

    const placeSupply = state.toLowerCase().includes("maharashtra") ? "27-Maharashtra" : state;
    setPlaceOfSupply(placeSupply);

    const siteAddr = srv.visit_address || address;
    if (shipToSameAsBillTo) {
      setShipToAddress(siteAddr);
    }

    if (cust.id) setSelectedCustomerId(cust.id);
    const srvNum = srv.service_number || srv.visit_number || `SRV-${srv.id}`;
    setPoNumber(srvNum);
    if (srv.visit_date || srv.service_date) {
      setPoDate(srv.visit_date || srv.service_date);
    }

    // Equipment / product name
    const equip = srv.equipment || srv.product || srv.description || "Water Purification System";
    const equipTitle = equip.toUpperCase().includes("D S AQUA") ? equip : `D S AQUA ® ${equip.toUpperCase()}`;

    const cost = parseFloat(srv.service_cost || srv.charge || 3500) || 3500;
    const taxable = cost;
    const gstAmt = parseFloat(((taxable * 18) / 100).toFixed(2));
    const total = parseFloat((taxable + gstAmt).toFixed(2));

    const srvTypeDisplay = srv.visit_type_display || srv.service_type || "Maintenance Service";

    setItems([
      {
        item_name: `SERVICE & REPAIR - ${equipTitle}`,
        description: `Job / Visit #: ${srvNum} | Equipment: ${equip} | Service Type: ${srvTypeDisplay} | Date: ${srv.visit_date || srv.service_date || ''}`,
        hsn_sac: "9987",
        quantity: 1,
        unit: "JOB",
        price_per_unit: cost,
        discount_percent: 0,
        discount_amount: 0,
        gst_rate: 18,
        gst_amount: gstAmt,
        taxable_amount: taxable,
        total_amount: total,
      }
    ]);

    setActiveServiceInfo({
      serviceNumber: srvNum,
      equipment: equip,
      serviceType: srvTypeDisplay,
      date: srv.visit_date || srv.service_date || "",
      status: srv.status_display || srv.status || "Completed"
    });
  };

  // AUTO-POPULATION: Direct Customer Selection
  const handleCustomerSelect = (custId) => {
    setSelectedCustomerId(custId);
    if (!custId) return;

    const cust = customersList.find((c) => String(c.id) === String(custId));
    if (!cust) return;

    const company = cust.name || cust.company_name || "";
    const contactPerson = cust.contact_person || "";
    const contact = cust.contact_number || cust.phone || "";
    const email = cust.email || "";
    const gstin = cust.gst_number || "";
    const pan = cust.pan_number || "";
    const state = cust.state || "Maharashtra";
    const city = cust.city || "";
    const address = cust.billing_address || cust.address || "";

    setBillToCompanyName(company ? `M/S. ${company.toUpperCase()}` : "");
    setBillToContactPerson(contactPerson);
    setBillToContact(contact);
    setBillToEmail(email);
    setBillToGstin(gstin);
    setBillToPan(pan);
    setBillToState(state);
    setBillToCity(city);
    setBillToAddress(address);

    const placeSupply = state.toLowerCase().includes("maharashtra") ? "27-Maharashtra" : state;
    setPlaceOfSupply(placeSupply);
  };

  const productOptions = useMemo(() => {
    return (availableProducts || []).map((p) => ({
      value: p.id,
      label: `${p.name || p.product_name || "Product"}${p.capacity ? ` (${p.capacity})` : ""}`,
      product: p,
    }));
  }, [availableProducts]);

  const handleSelectProduct = (product) => {
    if (!product) return;
    const price = parseFloat(product.unit_price) || 0;
    const parsedGst = parseFloat(product.gst_percentage ?? product.gst_rate);
    const gstRate = Number.isFinite(parsedGst) ? parsedGst : 18;
    const gstAmt = parseFloat(((price * gstRate) / 100).toFixed(2));
    setItems((prev) => [
      ...prev,
      {
        item_name: product.name || product.product_name || "",
        product_code: product.product_code || "",
        description: product.description || "",
        hsn_sac: product.hsn_sac_code || product.hsn_sac || "8421",
        quantity: 1,
        unit: String(product.unit || "NOS").toUpperCase(),
        price_per_unit: price,
        discount_percent: 0,
        discount_amount: 0,
        gst_rate: gstRate,
        gst_amount: gstAmt,
        taxable_amount: price,
        total_amount: parseFloat((price + gstAmt).toFixed(2)),
      },
    ]);
  };

  // Add Item to Invoice
  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      {
        item_name: "",
        description: "",
        hsn_sac: "8421",
        quantity: 1,
        unit: "NOS",
        price_per_unit: 0,
        discount_percent: 0,
        discount_amount: 0,
        gst_rate: 18,
        gst_amount: 0,
        taxable_amount: 0,
        total_amount: 0,
      }
    ]);
  };

  // Remove Item
  const handleRemoveItem = (index) => {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  // Update Item field with automatic live recalculation
  const handleItemChange = (index, field, value) => {
    setItems((prev) => {
      const updated = [...prev];
      const cur = { ...updated[index], [field]: value };

      const qty = parseFloat(field === "quantity" ? value : cur.quantity) || 0;
      const rate = parseFloat(field === "price_per_unit" ? value : cur.price_per_unit) || 0;
      const gross = qty * rate;

      let discAmt = parseFloat(field === "discount_amount" ? value : cur.discount_amount) || 0;
      let discPct = parseFloat(field === "discount_percent" ? value : cur.discount_percent) || 0;

      if (field === "discount_percent") {
        discAmt = parseFloat(((gross * discPct) / 100).toFixed(2));
        cur.discount_amount = discAmt;
      } else if (field === "discount_amount") {
        discPct = gross > 0 ? parseFloat(((discAmt / gross) * 100).toFixed(2)) : 0;
        cur.discount_percent = discPct;
      }

      const taxable = Math.max(0, gross - discAmt);
      const rawGst = field === "gst_rate" ? value : cur.gst_rate;
      const parsedGst = parseFloat(rawGst);
      const gstRate = Number.isFinite(parsedGst) ? Math.max(0, Math.min(100, parsedGst)) : 0;
      const gstAmt = parseFloat(((taxable * gstRate) / 100).toFixed(2));
      const lineTotal = parseFloat((taxable + gstAmt).toFixed(2));

      cur.taxable_amount = taxable;
      cur.gst_amount = gstAmt;
      cur.total_amount = lineTotal;

      updated[index] = cur;
      return updated;
    });
  };

  // LIVE FINANCIAL TOTALS
  const calculation = useMemo(() => {
    let subtotal = 0;
    let discountTotal = 0;
    let taxableTotal = 0;
    let totalGst = 0;
    const rateSet = new Set();

    items.forEach((it) => {
      const qty = parseFloat(it.quantity) || 0;
      const rate = parseFloat(it.price_per_unit) || 0;
      const gross = qty * rate;
      const disc = parseFloat(it.discount_amount) || 0;
      const taxable = Math.max(0, gross - disc);
      const parsedGst = parseFloat(it.gst_rate);
      const gstRate = Number.isFinite(parsedGst) ? Math.max(0, Math.min(100, parsedGst)) : 0;
      const gst = (taxable * gstRate) / 100;

      rateSet.add(gstRate);
      subtotal += gross;
      discountTotal += disc;
      taxableTotal += taxable;
      totalGst += gst;
    });

    const uniformGstRate = rateSet.size === 1 ? Array.from(rateSet)[0] : null;
    const igstRateLabel = uniformGstRate !== null ? `${Number(uniformGstRate.toFixed(2))}%` : "";
    const halfRateLabel = uniformGstRate !== null ? `${Number((uniformGstRate / 2).toFixed(2))}%` : "";

    const isIntrastate =
      (billToState || "").toLowerCase().includes("maharashtra") ||
      (billToState || "").startsWith("27");
    let cgstAmount = 0;
    let sgstAmount = 0;
    let igstAmount = 0;

    if (isIntrastate) {
      cgstAmount = parseFloat((totalGst / 2).toFixed(2));
      sgstAmount = parseFloat((totalGst / 2).toFixed(2));
    } else {
      igstAmount = parseFloat(totalGst.toFixed(2));
    }

    const unroundedTotal = taxableTotal + totalGst;
    const roundedGrandTotal = Math.round(unroundedTotal);
    const roundOff = parseFloat((roundedGrandTotal - unroundedTotal).toFixed(2));

    const rec = parseFloat(receivedAmount) || 0;
    const balance = Math.max(0, roundedGrandTotal - rec);
    const words = numberToIndianWords(roundedGrandTotal);

    return {
      subtotal: parseFloat(subtotal.toFixed(2)),
      discountTotal: parseFloat(discountTotal.toFixed(2)),
      taxableTotal: parseFloat(taxableTotal.toFixed(2)),
      totalGst: parseFloat(totalGst.toFixed(2)),
      cgstAmount,
      sgstAmount,
      igstAmount,
      igstRateLabel,
      halfRateLabel,
      roundOff,
      grandTotal: roundedGrandTotal,
      balance: parseFloat(balance.toFixed(2)),
      youSaved: parseFloat(discountTotal.toFixed(2)),
      words,
    };
  }, [items, billToState, receivedAmount]);

  // Reset manual received flag when modal closes and keep default received synced in Add mode
  useEffect(() => {
    if (!isOpen) {
      setReceivedEditedManually(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isEdit && isOpen && !receivedEditedManually) {
      setReceivedAmount(calculation.grandTotal);
    }
  }, [calculation.grandTotal, isEdit, isOpen, receivedEditedManually]);

  // SUBMIT FORM
  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!invoiceNumber.trim()) {
      Swal.fire({ icon: "error", title: "Validation Error", text: "Invoice number is required." });
      return;
    }

    if (!billToCompanyName.trim()) {
      Swal.fire({ icon: "error", title: "Validation Error", text: "Company / Client Name is required." });
      return;
    }

    if (items.length === 0 || !items[0].item_name) {
      Swal.fire({ icon: "error", title: "Validation Error", text: "At least one line item is required." });
      return;
    }

    setSaving(true);
    try {
      const fullBillToAddress = [billToAddress, billToCity, billToState]
        .filter(Boolean)
        .join(", ");

      const fullShipToAddress = shipToSameAsBillTo
        ? fullBillToAddress
        : [shipToAddress, shipToCity, shipToState].filter(Boolean).join(", ");

      const selectedService = servicesList.find((s) => String(s.id) === String(selectedServiceId));
      const linkedServiceId =
        invoiceType === "SERVICE" && selectedService && !selectedService.is_visit
          ? parseInt(selectedServiceId)
          : null;

      const payload = {
        invoice_type: invoiceType,
        document_type: documentType,
        project: invoiceType === "PROJECT" && selectedProjectId ? parseInt(selectedProjectId) : null,
        amc_contract: invoiceType === "AMC" && selectedAmcId ? parseInt(selectedAmcId) : null,
        service: linkedServiceId,
        customer: selectedCustomerId ? parseInt(selectedCustomerId) : null,

        company_name: companyDetails.company_name,
        company_address: companyDetails.company_address,
        company_phone: companyDetails.company_phone,
        company_email: companyDetails.company_email,
        company_gstin: companyDetails.company_gstin,
        company_state: companyDetails.company_state,

        invoice_number: invoiceNumber,
        invoice_date: invoiceDate,
        invoice_time: invoiceTime,
        place_of_supply: placeOfSupply,
        po_number: poNumber,
        po_date: poDate || null,

        bill_to_name: billToCompanyName,
        bill_to_address: fullBillToAddress,
        bill_to_contact: billToContact,
        bill_to_gstin: billToGstin,
        bill_to_state: billToState,

        ship_to_name: shipToSameAsBillTo ? billToCompanyName : (shipToCompanyName || billToCompanyName),
        ship_to_address: fullShipToAddress,
        ship_to_contact: shipToSameAsBillTo ? billToContact : (shipToContact || billToContact),
        ship_to_gstin: shipToSameAsBillTo ? billToGstin : (shipToGstin || billToGstin),
        ship_to_state: shipToSameAsBillTo ? billToState : (shipToState || billToState),

        billing_detail: selectedBillingDetailId ? parseInt(selectedBillingDetailId) : null,
        bank_name: bankName,
        bank_account_no: bankAccountNo,
        bank_ifsc: bankIfscCode,
        account_holder_name: bankAccountHolder,

        sub_total: calculation.subtotal,
        discount_total: calculation.discountTotal,
        taxable_amount: calculation.taxableTotal,
        cgst_amount: calculation.cgstAmount,
        sgst_amount: calculation.sgstAmount,
        igst_amount: calculation.igstAmount,
        round_off: calculation.roundOff,
        grand_total: calculation.grandTotal,
        received_amount: parseFloat(receivedAmount) || 0,
        balance_amount: calculation.balance,
        you_saved: calculation.youSaved,
        payment_mode: paymentMode,
        previous_balance: parseFloat(previousBalance) || 0,
        current_balance: parseFloat(currentBalance) || 0,
        amount_in_words: calculation.words,
        terms_conditions:
          selectedTerms.length > 0
            ? selectedTerms.map((t) => `${t.name}: ${t.description}`).join("\n")
            : isEdit
              ? termsAndConditions
              : "",
        terms_and_conditions: selectedTerms,
        status: calculation.balance <= 0 ? "PAID" : parseFloat(receivedAmount) > 0 ? "PARTIALLY_PAID" : "UNPAID",

        items: items.map((it) => {
          const qty = parseFloat(it.quantity) || 1;
          const rate = parseFloat(it.price_per_unit) || 0;
          const gross = qty * rate;
          const disc = parseFloat(it.discount_amount) || 0;
          const taxable = Math.max(0, gross - disc);
          const parsedGst = parseFloat(it.gst_rate);
          const gstRate = Number.isFinite(parsedGst) ? Math.max(0, Math.min(100, parsedGst)) : 0;
          const gstAmt = parseFloat(((taxable * gstRate) / 100).toFixed(2));
          const isIntrastate = (billToState || "").toLowerCase().includes("maharashtra") || (billToState || "").startsWith("27");

          return {
            item_name: it.item_name,
            hsn_sac: it.hsn_sac || "8421",
            quantity: qty,
            unit: it.unit || "NOS",
            price_per_unit: rate,
            discount_percent: parseFloat(it.discount_percent) || 0,
            discount_amount: disc,
            taxable_amount: taxable,
            gst_rate: gstRate,
            gst_amount: gstAmt,
            cgst_rate: isIntrastate ? gstRate / 2 : 0,
            cgst_amount: isIntrastate ? parseFloat((gstAmt / 2).toFixed(2)) : 0,
            sgst_rate: isIntrastate ? gstRate / 2 : 0,
            sgst_amount: isIntrastate ? parseFloat((gstAmt / 2).toFixed(2)) : 0,
            igst_rate: !isIntrastate ? gstRate : 0,
            igst_amount: !isIntrastate ? gstAmt : 0,
            total_amount: parseFloat((taxable + gstAmt).toFixed(2)),
          };
        }),
      };

      const url = isEdit ? `invoice/invoices/${invoiceId}/` : "invoice/invoices/";
      const method = isEdit ? "put" : "post";
      const res = await api[method](url, payload);

      const isProformaDoc = documentType === "PROFORMA";
      Swal.fire({
        icon: "success",
        title: isEdit
          ? (isProformaDoc ? "Proforma Updated" : "Invoice Updated")
          : (isProformaDoc ? "Proforma Created" : "Invoice Created"),
        text: `${isProformaDoc ? "Proforma Invoice" : "Tax Invoice"} #${res.data?.invoice_number || invoiceNumber} saved successfully.`,
        timer: 1600,
        showConfirmButton: false,
      });

      onSuccess && onSuccess(res.data);
      onClose && onClose();
    } catch (err) {
      console.error("Save error:", err);
      const msg = err.response?.data ? JSON.stringify(err.response.data) : err.message;
      Swal.fire({ icon: "error", title: "Save Failed", text: msg || "Failed to save invoice" });
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center z-50 lg:pl-64 p-3 sm:p-4 animate-fade-in font-sans">
      <div className="bg-white rounded-xl shadow-xl border border-slate-100 max-w-4xl w-full mx-auto relative max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header Bar matching AddLeadForm */}
        <div className="bg-white px-6 pt-5 pb-3 flex justify-between items-start border-b border-slate-100 shrink-0">
          <div>
            <h3 className="text-xl font-bold text-slate-900">
              {isEdit
                ? `Edit ${documentType === "PROFORMA" ? "Proforma Invoice" : "Tax Invoice"} #${invoiceNumber}`
                : `Add ${documentType === "PROFORMA" ? "Proforma Invoice" : "Tax Invoice"}`}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {documentType === "PROFORMA"
                ? "Generate quotation or advance proforma invoices auto-filled from Projects, AMC Contracts, or Services"
                : "Generate GST-compliant tax invoices auto-filled from Projects, AMC Contracts, or Services"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 transition-colors p-1 rounded-lg hover:bg-slate-50 cursor-pointer"
            title="Close"
          >
            <RxCross2 size={18} />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-6 overflow-y-auto flex-1 scrollbar-thin text-slate-800">
          <form id="taxInvoiceForm" onSubmit={handleSubmit} className="space-y-6">
            {/* DOCUMENT TYPE SELECTOR (Tax Invoice vs Proforma Invoice) */}
            <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
                  Invoice Document Classification
                </span>
                <span className="text-[11px] text-slate-400">
                  Choose whether to issue an official GST Tax Invoice or an advance Proforma Invoice
                </span>
              </div>
              <div className="flex items-center bg-white p-1 rounded-lg border border-slate-200 shadow-2xs gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setDocumentType("TAX_INVOICE")}
                  className={`px-3.5 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer ${documentType === "TAX_INVOICE"
                    ? "bg-sky-600 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                    }`}
                >
                  Tax Invoice
                </button>
                <button
                  type="button"
                  onClick={() => setDocumentType("PROFORMA")}
                  className={`px-3.5 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer ${documentType === "PROFORMA"
                    ? "bg-amber-600 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                    }`}
                >
                  Proforma Invoice
                </button>
              </div>
            </div>

            {/* 1. SOURCE SELECTOR TABS */}
            <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200/80 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-sky-600"></span>
                  Select Invoice Source
                </span>
                <span className="text-[11px] text-slate-400">Pulls customer, GSTIN, address & items automatically</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { type: "PROJECT", label: "Project", icon: Briefcase, desc: "Water plants & projects" },
                  { type: "AMC", label: "AMC Contract", icon: ShieldAlert, desc: "Annual maintenance" },
                  { type: "SERVICE", label: "Service Job", icon: Wrench, desc: "Service & breakdown visits" },
                  { type: "DIRECT", label: "Direct Sales", icon: UserCheck, desc: "Manual / Direct client" },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const isSelected = invoiceType === tab.type;
                  return (
                    <button
                      type="button"
                      key={tab.type}
                      onClick={() => {
                        setInvoiceType(tab.type);
                        setSelectedProjectId("");
                        setSelectedAmcId("");
                        setSelectedCycleId("");
                        setSelectedCycle(null);
                        setAvailableCycles([]);
                        setSelectedServiceId("");
                        setSelectedCustomerId("");
                        setActiveAmcInfo(null);
                        setActiveProjectInfo(null);
                        setActiveServiceInfo(null);
                      }}
                      className={`flex flex-col text-left p-2.5 rounded-xl border transition-all cursor-pointer ${isSelected
                        ? "border-sky-600 bg-sky-50 text-sky-900 ring-2 ring-sky-500/20 shadow-xs"
                        : "border-slate-200 bg-white hover:border-slate-300 text-slate-700"
                        }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <Icon className={`w-4 h-4 ${isSelected ? "text-sky-600" : "text-slate-500"}`} />
                        <span className="text-xs font-bold">{tab.label}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 mt-0.5">{tab.desc}</span>
                    </button>
                  );
                })}
              </div>

              {/* Dynamic Source Dropdown & Rich Selection Summary */}
              <div className="pt-2 space-y-2">
                {invoiceType === "PROJECT" && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Select Project <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={selectedProjectId}
                      onChange={(e) => handleProjectSelect(e.target.value)}
                      className="w-full text-xs font-medium border border-slate-200 rounded-lg px-3 py-2 bg-white focus:outline-hidden focus:ring-1 focus:ring-sky-500"
                    >
                      <option value="">-- Choose Project ({projectsList.length} available) --</option>
                      {projectsList.map((p) => {
                        const custName = p.customer_details?.name || p.customer_details?.company_name || p.customer_name || "Customer";
                        const prod = Array.isArray(p.product) ? p.product.join(", ") : p.product || "Water Plant";
                        return (
                          <option key={p.id} value={p.id}>
                            {p.project_code || `PRJ-${p.id}`} • {custName} — {prod} (₹{parseFloat(p.project_value || 0).toLocaleString()})
                          </option>
                        );
                      })}
                    </select>

                    {/* Active Project Details Card */}
                    {activeProjectInfo && (
                      <div className="bg-sky-50/70 border border-sky-200/80 rounded-xl p-3 mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs animate-fade-in">
                        <div>
                          <span className="text-[10px] font-semibold text-slate-400 block uppercase">Project Code:</span>
                          <span className="font-bold text-sky-900">{activeProjectInfo.projectCode}</span>
                        </div>
                        <div>
                          <span className="text-[10px] font-semibold text-slate-400 block uppercase">Product / Plant:</span>
                          <span className="font-bold text-slate-800">{activeProjectInfo.product}</span>
                        </div>
                        <div>
                          <span className="text-[10px] font-semibold text-slate-400 block uppercase">Project Value:</span>
                          <span className="font-bold text-slate-800">₹{parseFloat(activeProjectInfo.projectValue || 0).toLocaleString()}</span>
                        </div>
                        <div>
                          <span className="text-[10px] font-semibold text-slate-400 block uppercase">Stage:</span>
                          <span className="font-bold text-emerald-700">{activeProjectInfo.stage}</span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {invoiceType === "AMC" && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Select AMC Contract <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={selectedAmcId}
                        onChange={(e) => handleAmcContractSelect(e.target.value)}
                        className="w-full text-xs font-medium border border-slate-200 rounded-lg px-3 py-2 bg-white focus:outline-hidden focus:ring-1 focus:ring-sky-500"
                      >
                        <option value="">-- Choose AMC Contract ({amcList.length} available) --</option>
                        {amcList.map((c) => {
                          const custName = c.customer_details?.name || c.customer_details?.company_name || c.customer_name || "Customer";
                          const prod = c.product || "Water Purifier";
                          const cycCount = Array.isArray(c.cycles) ? c.cycles.length : 0;
                          const hasRen = cycCount > 1 || (c.cycles && c.cycles.some((cyc) => cyc.cycle_number > 1));
                          return (
                            <option key={c.id} value={c.id}>
                              {c.contract_id || `AMC-${c.id}`} • {custName} — {prod} (₹{parseFloat(c.annual_value || 0).toLocaleString()}){" "}
                              {hasRen ? `[🔄 Renewals: ${cycCount} Terms]` : ""}
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    {/* RENEWAL CYCLE SELECTOR - Appears when selected AMC has renewals */}
                    {selectedAmcId && (availableCycles.length > 1 || availableCycles.some((cyc) => cyc.cycle_number > 1)) && (
                      <div className="bg-sky-50/70 border border-sky-200/90 rounded-lg p-3 space-y-2 animate-fade-in">
                        <label className="block text-xs font-semibold text-slate-700 flex items-center justify-between">
                          <span className="flex items-center gap-1.5 text-sky-900">
                            <RefreshCw className="w-3.5 h-3.5 text-sky-600" />
                            Select Contract / Renewal Cycle:
                          </span>
                          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100/90 px-2 py-0.5 rounded-full border border-emerald-300">
                            🔄 AMC Renewals Available ({availableCycles.length} terms)
                          </span>
                        </label>
                        <select
                          value={selectedCycleId}
                          onChange={(e) => handleCycleSelect(e.target.value)}
                          className="w-full px-3 py-2 text-xs font-medium border border-sky-300 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-sky-500 bg-white shadow-2xs"
                        >
                          {availableCycles.map((cyc) => {
                            const isRen = cyc.cycle_number > 1;
                            const termLabel = isRen ? `Cycle #${cyc.cycle_number} - AMC Renewal` : `Cycle #1 - Initial Term`;
                            const dates = cyc.start_date && cyc.end_date ? `(${cyc.start_date} to ${cyc.end_date})` : "";
                            const val = parseFloat(cyc.annual_value || 0).toLocaleString();
                            const st = cyc.status ? `[${cyc.status.toUpperCase()}]` : "";
                            return (
                              <option key={cyc.id} value={cyc.id}>
                                {termLabel} {dates} • ₹{val} {st}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    )}

                    {/* Active AMC & Renewal Details Card */}
                    {activeAmcInfo && (
                      <div className="bg-sky-50/80 border border-sky-200 rounded-xl p-3.5 space-y-2 mt-2 animate-fade-in">
                        <div className="flex items-center justify-between pb-1.5 border-b border-sky-200/60">
                          <div className="flex items-center gap-1.5">
                            <Repeat className="w-3.5 h-3.5 text-sky-700" />
                            <span className="text-xs font-bold text-sky-950 uppercase tracking-wider">
                              AMC Contract &amp; Renewal Term Details
                            </span>
                          </div>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${activeAmcInfo.isRenewal ? "bg-amber-100 text-amber-800 border-amber-200" : "bg-emerald-100 text-emerald-800 border-emerald-200"
                            }`}>
                            {activeAmcInfo.cycleLabel} • {activeAmcInfo.status.toUpperCase()}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                          <div>
                            <span className="text-[10px] font-semibold text-slate-400 block uppercase">Product / Equipment:</span>
                            <span className="font-bold text-slate-800">{activeAmcInfo.product}</span>
                          </div>
                          <div>
                            <span className="text-[10px] font-semibold text-slate-400 block uppercase">Contract Period:</span>
                            <span className="font-bold text-slate-800">{activeAmcInfo.startDate || "N/A"} to {activeAmcInfo.endDate || "N/A"}</span>
                          </div>
                          <div>
                            <span className="text-[10px] font-semibold text-slate-400 block uppercase">Number of Visits:</span>
                            <span className="font-bold text-slate-800">{activeAmcInfo.noOfVisits} Visits</span>
                          </div>
                          <div>
                            <span className="text-[10px] font-semibold text-slate-400 block uppercase">Visit Frequency:</span>
                            <span className="font-bold text-slate-800 capitalize">{activeAmcInfo.frequency}</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {invoiceType === "SERVICE" && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Select Service Record / Visit <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={selectedServiceId}
                      onChange={(e) => handleServiceSelect(e.target.value)}
                      className="w-full text-xs font-medium border border-slate-200 rounded-lg px-3 py-2 bg-white focus:outline-hidden focus:ring-1 focus:ring-sky-500"
                    >
                      <option value="">-- Choose Service / Visit ({servicesList.length} available) --</option>
                      {servicesList.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.display_label || `${s.service_number || s.visit_number || `SRV-${s.id}`} • ${s.customer_details?.name || 'Customer'}`}
                        </option>
                      ))}
                    </select>

                    {/* Active Service Job Details Card */}
                    {activeServiceInfo && (
                      <div className="bg-sky-50/70 border border-sky-200/80 rounded-xl p-3 mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs animate-fade-in">
                        <div>
                          <span className="text-[10px] font-semibold text-slate-400 block uppercase">Service / Visit #:</span>
                          <span className="font-bold text-sky-900">{activeServiceInfo.serviceNumber}</span>
                        </div>
                        <div>
                          <span className="text-[10px] font-semibold text-slate-400 block uppercase">Equipment / Product:</span>
                          <span className="font-bold text-slate-800">{activeServiceInfo.equipment}</span>
                        </div>
                        <div>
                          <span className="text-[10px] font-semibold text-slate-400 block uppercase">Service Type:</span>
                          <span className="font-bold text-slate-800">{activeServiceInfo.serviceType}</span>
                        </div>
                        <div>
                          <span className="text-[10px] font-semibold text-slate-400 block uppercase">Date & Status:</span>
                          <span className="font-bold text-emerald-700">{activeServiceInfo.date} • {activeServiceInfo.status}</span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {invoiceType === "DIRECT" && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Select Existing Customer (Optional)
                    </label>
                    <select
                      value={selectedCustomerId}
                      onChange={(e) => handleCustomerSelect(e.target.value)}
                      className="w-full text-xs font-medium border border-slate-200 rounded-lg px-3 py-2 bg-white focus:outline-hidden focus:ring-1 focus:ring-sky-500"
                    >
                      <option value="">-- Choose Customer ({customersList.length} available) --</option>
                      {customersList.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.customer_code ? `${c.customer_code} • ` : ""}{c.name || c.company_name} ({c.city || "India"})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            {/* 2. INVOICE META & DOCUMENT DETAILS */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 pb-1 border-b border-slate-100 flex items-center justify-between">
                <span>Invoice & Document Details</span>
                <span className="text-[10px] text-sky-700 font-semibold bg-sky-50 px-2 py-0.5 rounded border border-sky-100">
                  Sequential Tax Document
                </span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {/* Invoice Number (Auto-Generated & Read-Only / Locked) */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-slate-600">
                      Invoice Number <span className="text-red-500">*</span>
                    </label>
                    <span className="text-[10px] font-bold text-sky-600 bg-sky-50 px-1.5 py-0.2 rounded border border-sky-100 flex items-center gap-1">
                      <Sparkles className="w-2.5 h-2.5" />
                      Auto-Generated (Locked)
                    </span>
                  </div>
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      value={invoiceNumber}
                      readOnly
                      title="Invoice number is automatically generated and cannot be modified"
                      className="w-full px-3 py-2 text-sm font-bold text-slate-700 border border-slate-200 rounded-lg bg-slate-100/90 cursor-not-allowed select-none pr-8 focus:outline-hidden shadow-2xs"
                      placeholder="Fetching next number..."
                      required
                    />
                    <button
                      type="button"
                      onClick={fetchNextInvoiceNumber}
                      title="Sync next invoice number from server"
                      className="absolute right-2 text-slate-400 hover:text-sky-600 p-1 cursor-pointer transition-colors"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${fetchingNumber ? "animate-spin text-sky-600" : ""}`} />
                    </button>
                  </div>
                </div>

                {/* Invoice Date */}
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-600">
                    Invoice Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={invoiceDate}
                    onChange={(e) => setInvoiceDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-sky-500 bg-white"
                    required
                  />
                </div>

                {/* Invoice Time */}
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-600">Invoice Time</label>
                  <input
                    type="text"
                    value={invoiceTime}
                    onChange={(e) => setInvoiceTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-sky-500 bg-white"
                    placeholder="11:00 AM"
                  />
                </div>

                {/* Place of Supply */}
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-600">
                    Place of Supply <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={placeOfSupply}
                    onChange={(e) => setPlaceOfSupply(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-sky-500 bg-white"
                    placeholder="27-Maharashtra"
                    required
                  />
                </div>

                {/* PO Number */}
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-600">PO / Reference Number</label>
                  <input
                    type="text"
                    value={poNumber}
                    onChange={(e) => setPoNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-sky-500 bg-white"
                    placeholder="e.g. PO-2026-088"
                  />
                </div>

                {/* PO Date */}
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-600">PO Date</label>
                  <input
                    type="date"
                    value={poDate}
                    onChange={(e) => setPoDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-sky-500 bg-white"
                  />
                </div>
              </div>
            </div>

            {/* 3. BILL TO PARTY (Matching AddQuotation Layout Exactly) */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 pb-1 border-b border-slate-100 flex items-center justify-between">
                <span>1. Bill To Party (Client / Invoicing Details)</span>
                {billToCompanyName && (
                  <span className="text-[10px] font-semibold bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded border border-emerald-200 flex items-center gap-1">
                    <MdCheckCircle className="text-xs text-emerald-600" />
                    Client Selected
                  </span>
                )}
              </h4>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Company Name */}
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-600">
                    Company / Client Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={billToCompanyName}
                    onChange={(e) => setBillToCompanyName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-sky-500 bg-white font-medium"
                    placeholder="M/S. Sunrise Textile Processing Mills"
                    required
                  />
                </div>

                {/* Contact Person */}
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-600">Contact Person</label>
                  <input
                    type="text"
                    value={billToContactPerson}
                    onChange={(e) => setBillToContactPerson(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-sky-500 bg-white"
                    placeholder="e.g. Mahesh Patel"
                  />
                </div>

                {/* Mobile / Contact Number */}
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-600">
                    Mobile / Contact Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={billToContact}
                    onChange={(e) => setBillToContact(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-sky-500 bg-white"
                    placeholder="9825011223"
                    required
                  />
                </div>

                {/* Email Address */}
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-600">Email Address</label>
                  <input
                    type="email"
                    value={billToEmail}
                    onChange={(e) => setBillToEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-sky-500 bg-white"
                    placeholder="billing@company.com"
                  />
                </div>

                {/* State Dropdown */}
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-600">State</label>
                  <select
                    value={billToState}
                    onChange={(e) => {
                      const val = e.target.value;
                      setBillToState(val);
                      setBillToCity("");
                      setPlaceOfSupply(val.toLowerCase().includes("maharashtra") ? "27-Maharashtra" : val);
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-sky-500 bg-white h-[38px]"
                  >
                    <option value="">Select State</option>
                    {states.map((st) => (
                      <option key={st.isoCode} value={st.name}>
                        {st.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* City Dropdown */}
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-600">City</label>
                  {billToCities.length > 0 ? (
                    <select
                      value={billToCity}
                      onChange={(e) => setBillToCity(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-sky-500 bg-white h-[38px]"
                    >
                      <option value="">Select City</option>
                      {billToCities.map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={billToCity}
                      onChange={(e) => setBillToCity(e.target.value)}
                      placeholder="Enter city"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-sky-500 bg-white h-[38px]"
                    />
                  )}
                </div>

                {/* Billing Address Textarea */}
                <div className="space-y-1 md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600">
                    Billing Address Details <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    rows={2}
                    value={billToAddress}
                    onChange={(e) => setBillToAddress(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-sky-500 bg-white"
                    placeholder="Enter complete company billing address, street, landmark, PIN..."
                    required
                  />
                </div>

                {/* GST Number */}
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-600">GST Number</label>
                  <input
                    type="text"
                    value={billToGstin}
                    onChange={(e) => setBillToGstin(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-sky-500 bg-white"
                    placeholder="24AAACS7890E1Z1"
                    maxLength={15}
                  />
                </div>

                {/* PAN Number */}
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-600">PAN Number</label>
                  <input
                    type="text"
                    value={billToPan}
                    onChange={(e) => setBillToPan(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-sky-500 bg-white"
                    placeholder="AAACS7890E"
                    maxLength={10}
                  />
                </div>
              </div>
            </div>

            {/* 4. SHIP TO PARTY (Matching AddQuotation Layout Exactly) */}
            <div className="space-y-3 pt-1">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Ship To Party (Installation Site / Delivery Address)
                  </h4>
                </div>

                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={shipToSameAsBillTo}
                      onChange={(e) => setShipToSameAsBillTo(e.target.checked)}
                      className="rounded border-slate-300 text-sky-600 focus:ring-sky-500 h-3.5 w-3.5"
                    />
                    <span>Same as Bill To</span>
                  </label>
                </div>
              </div>

              {shipToSameAsBillTo ? (
                <div className="p-3 bg-emerald-50/60 border border-emerald-100 rounded-lg text-xs text-emerald-800 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MdCheckCircle className="text-base text-emerald-600" />
                    <span>Shipping and site installation address matches the Billing Party details above.</span>
                  </div>
                  <span className="font-semibold text-sky-700 text-[11px] bg-white px-2 py-0.5 rounded border border-emerald-200">
                    Same as Bill To
                  </span>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1 animate-fade-in">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-600">Ship To Company / Site Name</label>
                    <input
                      type="text"
                      value={shipToCompanyName}
                      onChange={(e) => setShipToCompanyName(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-sky-500 bg-white"
                      placeholder="Site Name"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-600">Site Contact Person</label>
                    <input
                      type="text"
                      value={shipToContactPerson}
                      onChange={(e) => setShipToContactPerson(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-sky-500 bg-white"
                      placeholder="Site Engineer / Receiver"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-600">Site Contact Phone</label>
                    <input
                      type="text"
                      value={shipToContact}
                      onChange={(e) => setShipToContact(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-sky-500 bg-white"
                      placeholder="Contact number"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-600">Site State</label>
                    <select
                      value={shipToState}
                      onChange={(e) => {
                        setShipToState(e.target.value);
                        setShipToCity("");
                      }}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-sky-500 bg-white h-[38px]"
                    >
                      <option value="">Select State</option>
                      {states.map((st) => (
                        <option key={st.isoCode} value={st.name}>
                          {st.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-600">Site City</label>
                    {shipToCities.length > 0 ? (
                      <select
                        value={shipToCity}
                        onChange={(e) => setShipToCity(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-sky-500 bg-white h-[38px]"
                      >
                        <option value="">Select City</option>
                        {shipToCities.map((c) => (
                          <option key={c.name} value={c.name}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={shipToCity}
                        onChange={(e) => setShipToCity(e.target.value)}
                        placeholder="Enter site city"
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-sky-500 bg-white h-[38px]"
                      />
                    )}
                  </div>

                  <div className="space-y-1 md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-600">Site / Installation Address</label>
                    <textarea
                      rows={2}
                      value={shipToAddress}
                      onChange={(e) => setShipToAddress(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-sky-500 bg-white"
                      placeholder="Full plant/site installation address..."
                    />
                  </div>
                </div>
              )}
            </div>

            {/* 5. INVOICE LINE ITEMS (Styled matching AddQuotation) */}
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-slate-100">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Line Items * ({items.length})
                </h4>
                <button
                  type="button"
                  onClick={handleAddItem}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition-colors cursor-pointer"
                >
                  <MdAdd size={15} />
                  Add Custom Row
                </button>
              </div>

              <div className="space-y-1">
                <Select
                  options={productOptions}
                  value={null}
                  placeholder="Search and select product to add..."
                  isClearable
                  onChange={(selected) => {
                    if (selected) {
                      handleSelectProduct(selected.product);
                    }
                  }}
                  styles={{
                    control: (base) => ({
                      ...base,
                      minHeight: "38px",
                      fontSize: "13px",
                      borderColor: "#e2e8f0",
                      borderRadius: "0.5rem",
                      "&:hover": { borderColor: "#cbd5e1" },
                    }),
                    menu: (base) => ({ ...base, zIndex: 50, fontSize: "12px" }),
                  }}
                />
              </div>

              <div className="overflow-x-auto border border-slate-200/80 rounded-lg shadow-2xs bg-white">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <tr>
                      <th className="px-2 py-2 text-left">#</th>
                      <th className="px-2.5 py-2 text-left min-w-[190px]">Product</th>
                      <th className="px-1.5 py-2 text-left">HSN/SAC</th>
                      <th className="px-1.5 py-2 text-center">Qty</th>
                      <th className="px-1.5 py-2 text-center">Unit</th>
                      <th className="px-1.5 py-2 text-right">Unit Price</th>
                      <th className="px-1.5 py-2 text-center">Disc (₹)</th>
                      <th className="px-1.5 py-2 text-center">GST %</th>
                      <th className="px-2 py-2 text-right">Total</th>
                      <th className="px-1.5 py-2 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((item, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50 align-top">
                        <td className="px-2 py-2.5 text-slate-400 font-medium">{idx + 1}</td>
                        <td className="px-2.5 py-2">
                          <input
                            type="text"
                            value={item.item_name}
                            onChange={(e) => handleItemChange(idx, "item_name", e.target.value)}
                            placeholder="Item name / product model..."
                            className="w-full font-semibold text-slate-900 border border-transparent hover:border-slate-200 focus:border-blue-500 rounded px-1.5 py-0.5 focus:outline-none bg-transparent focus:bg-white transition-colors"
                            required
                          />
                          {item.product_code && (
                            <div className="text-[10px] text-slate-400 px-1.5">{item.product_code}</div>
                          )}
                          <textarea
                            rows={2}
                            value={item.description}
                            onChange={(e) => handleItemChange(idx, "description", e.target.value)}
                            placeholder="Description (specifications, warranty, etc.)..."
                            className="w-full mt-1 text-[11px] text-slate-600 border border-slate-200 rounded-md px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-500 bg-white resize-y"
                          />
                        </td>
                        <td className="px-1.5 py-2">
                          <input
                            type="text"
                            value={item.hsn_sac}
                            onChange={(e) => handleItemChange(idx, "hsn_sac", e.target.value)}
                            className="w-16 px-1.5 py-1 border border-slate-200 rounded text-slate-600 text-left bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                        </td>
                        <td className="px-1.5 py-2 text-center">
                          <input
                            type="number"
                            min="0.01"
                            step="any"
                            value={item.quantity}
                            onChange={(e) => handleItemChange(idx, "quantity", e.target.value)}
                            className="w-14 px-1.5 py-1 border border-slate-200 rounded text-center bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                        </td>
                        <td className="px-1.5 py-2 text-center">
                          <select
                            value={String(item.unit || "NOS").toUpperCase()}
                            onChange={(e) => handleItemChange(idx, "unit", e.target.value)}
                            className="w-[68px] px-1 py-1 border border-slate-200 rounded text-center bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                          >
                            <option value="NOS">NOS</option>
                            <option value="SET">SET</option>
                            <option value="LOT">LOT</option>
                            <option value="YR">YR</option>
                            <option value="JOB">JOB</option>
                            <option value="MTR">MTR</option>
                          </select>
                        </td>
                        <td className="px-1.5 py-2 text-right">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.price_per_unit}
                            onChange={(e) => handleItemChange(idx, "price_per_unit", e.target.value)}
                            className="w-20 px-1.5 py-1 border border-slate-200 rounded text-right bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                        </td>
                        <td className="px-1.5 py-2 text-center">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.discount_amount ?? 0}
                            onChange={(e) => handleItemChange(idx, "discount_amount", e.target.value)}
                            className="w-16 px-1.5 py-1 border border-slate-200 rounded text-center bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                            placeholder="0"
                          />
                        </td>
                        <td className="px-1.5 py-2 text-center">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="0.01"
                            value={item.gst_rate ?? 0}
                            onChange={(e) => handleItemChange(idx, "gst_rate", e.target.value)}
                            className="w-14 px-1.5 py-1 border border-slate-200 rounded text-center bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                        </td>
                        <td className="px-2 py-2 text-right font-semibold text-slate-900 whitespace-nowrap">
                          ₹{parseFloat(item.total_amount || 0).toFixed(2)}
                        </td>
                        <td className="px-1.5 py-2 text-center">
                          {items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(idx)}
                              className="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                              title="Delete Item"
                            >
                              <MdDelete size={16} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-50 border-t border-slate-200 font-medium">
                    <tr>
                      <td colSpan="8" className="px-3 py-1.5 text-right text-slate-600">Subtotal:</td>
                      <td className="px-3 py-1.5 text-right font-semibold text-slate-900 whitespace-nowrap">
                        ₹{calculation.taxableTotal.toFixed(2)}
                      </td>
                      <td></td>
                    </tr>
                    <tr>
                      <td colSpan="8" className="px-3 py-1.5 text-right text-slate-600">
                        {calculation.totalGst === 0
                          ? "GST (0%):"
                          : calculation.igstAmount > 0
                          ? `GST (${calculation.igstRateLabel ? `IGST ${calculation.igstRateLabel}` : "IGST"}):`
                          : `GST (${
                              calculation.halfRateLabel
                                ? `CGST ${calculation.halfRateLabel} + SGST ${calculation.halfRateLabel} = ${calculation.igstRateLabel}`
                                : "CGST + SGST"
                            }):`}
                      </td>
                      <td className="px-3 py-1.5 text-right font-semibold text-slate-900 whitespace-nowrap">
                        ₹{calculation.totalGst.toFixed(2)}
                      </td>
                      <td></td>
                    </tr>
                    {calculation.discountTotal > 0 && (
                      <tr>
                        <td colSpan="8" className="px-3 py-1.5 text-right text-emerald-600">Discount:</td>
                        <td className="px-3 py-1.5 text-right font-semibold text-emerald-600 whitespace-nowrap">
                          - ₹{calculation.discountTotal.toFixed(2)}
                        </td>
                        <td></td>
                      </tr>
                    )}
                    <tr className="border-t border-slate-200 font-bold text-slate-900">
                      <td colSpan="8" className="px-3 py-2 text-right">Grand Total:</td>
                      <td className="px-3 py-2 text-right text-blue-600 text-sm whitespace-nowrap">
                        ₹{calculation.grandTotal.toFixed(2)}
                      </td>
                      <td></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* 6. BANKING DETAILS & COMMERCIAL TERMS */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-1">
              {/* Pay To Bank Selector */}
              <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200/80 space-y-3">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5 pb-1 border-b border-slate-200">
                  <CreditCard className="w-3.5 h-3.5 text-sky-600" />
                  Pay To: Company Bank Account
                </span>

                <div className="space-y-2 text-xs">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Select Bank Account</label>
                    <select
                      value={selectedBillingDetailId}
                      onChange={(e) => handleBankChange(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white focus:outline-hidden focus:ring-1 focus:ring-sky-500"
                    >
                      <option value="">-- Choose Account --</option>
                      {billingDetailsList.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.bank_name} • {b.account_number} ({b.account_holder_name})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-slate-600 bg-white p-2.5 rounded-lg border border-slate-200/60">
                    <div>
                      <span className="text-slate-400 block">Bank Name:</span>
                      <span className="font-semibold text-slate-800">{bankName}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">A/C Number:</span>
                      <span className="font-semibold text-slate-800">{bankAccountNo}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">IFSC Code:</span>
                      <span className="font-semibold text-slate-800">{bankIfscCode}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Beneficiary:</span>
                      <span className="font-semibold text-slate-800">{bankAccountHolder}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Live Totals & Payment Summary Card */}
              <div className="bg-sky-50/40 p-4 rounded-xl border border-sky-100 space-y-2.5">
                <span className="text-xs font-bold text-sky-900 uppercase tracking-wider flex items-center justify-between pb-1 border-b border-sky-200/60">
                  <span>Financial Summary</span>
                  <span className="text-[10px] font-bold bg-white text-sky-700 px-2 py-0.5 rounded border border-sky-200">
                    {calculation.cgstAmount > 0 ? "Intrastate GST (CGST+SGST)" : "Interstate GST (IGST)"}
                  </span>
                </span>

                <div className="space-y-1.5 text-xs divide-y divide-slate-100">
                  <div className="flex justify-between text-slate-600 pt-0.5">
                    <span>Sub Total (Gross):</span>
                    <span className="font-semibold text-slate-800">₹{calculation.subtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                  </div>

                  {calculation.discountTotal > 0 && (
                    <div className="flex justify-between text-emerald-600 pt-1">
                      <span>Total Discount:</span>
                      <span className="font-semibold">- ₹{calculation.discountTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                    </div>
                  )}

                  <div className="flex justify-between text-slate-600 pt-1">
                    <span>Taxable Amount:</span>
                    <span className="font-semibold text-slate-800">₹{calculation.taxableTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                  </div>

                  {calculation.cgstAmount > 0 && (
                    <>
                      <div className="flex justify-between text-slate-600 pt-1">
                        <span>CGST{calculation.halfRateLabel ? ` (${calculation.halfRateLabel})` : ""}:</span>
                        <span className="font-semibold text-slate-800">₹{calculation.cgstAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                      </div>
                      <div className="flex justify-between text-slate-600 pt-1">
                        <span>SGST{calculation.halfRateLabel ? ` (${calculation.halfRateLabel})` : ""}:</span>
                        <span className="font-semibold text-slate-800">₹{calculation.sgstAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                      </div>
                    </>
                  )}

                  {calculation.igstAmount > 0 && (
                    <div className="flex justify-between text-slate-600 pt-1">
                      <span>IGST{calculation.igstRateLabel ? ` (${calculation.igstRateLabel})` : ""}:</span>
                      <span className="font-semibold text-slate-800">₹{calculation.igstAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                    </div>
                  )}

                  {calculation.totalGst === 0 && (
                    <div className="flex justify-between text-slate-500 pt-1">
                      <span>GST (0%):</span>
                      <span className="font-semibold text-slate-700">₹0.00</span>
                    </div>
                  )}

                  {calculation.roundOff !== 0 && (
                    <div className="flex justify-between text-slate-500 pt-1 text-[11px]">
                      <span>Round off:</span>
                      <span>{calculation.roundOff > 0 ? `+ ₹${calculation.roundOff}` : `- ₹${Math.abs(calculation.roundOff)}`}</span>
                    </div>
                  )}

                  <div className="flex justify-between items-center text-sm font-bold text-slate-900 pt-2 border-t border-slate-300">
                    <span className="text-base text-sky-900">Grand Total:</span>
                    <span className="text-lg text-sky-700">₹{calculation.grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                  </div>

                  <div className="text-[11px] text-slate-500 italic pt-1">
                    "{calculation.words}"
                  </div>

                  {/* Payment settlement */}
                  <div className="pt-2 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Amount Received</label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={receivedAmount}
                        onChange={(e) => {
                          setReceivedEditedManually(true);
                          setReceivedAmount(e.target.value);
                        }}
                        className="w-full px-2 py-1 text-xs font-bold text-emerald-700 border border-slate-200 rounded bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Payment Mode</label>
                      <select
                        value={paymentMode}
                        onChange={(e) => setPaymentMode(e.target.value)}
                        className="w-full px-2 py-1 text-xs border border-slate-200 rounded bg-white font-medium"
                      >
                        <option value="ICICI BANK">ICICI BANK</option>
                        <option value="NEFT/RTGS">NEFT / RTGS</option>
                        <option value="UPI">UPI</option>
                        <option value="CASH">CASH</option>
                        <option value="CHEQUE">CHEQUE</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex justify-between items-center text-xs font-bold pt-2">
                    <span className="text-slate-600">Balance Pending:</span>
                    <span className={`text-sm ${calculation.balance > 0 ? "text-amber-600" : "text-emerald-600"}`}>
                      ₹{calculation.balance.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 7. COMMERCIAL TERMS & CONDITIONS (Same as Quotation) */}
            <div className="pt-1">
              <QuotationTermsSelector
                selectedTerms={selectedTerms}
                onChange={setSelectedTerms}
                isEdit={isEdit}
                legacyTermsText={termsAndConditions}
              />
            </div>

          </form>
        </div>

        {/* Footer Bar matching AddLeadForm & AddBillOfSupplyModal */}
        <div className="bg-slate-50 px-6 py-3 border-t border-slate-100 flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="taxInvoiceForm"
            disabled={saving}
            className={`px-5 py-2 text-xs font-semibold text-white rounded-lg transition-colors shadow-2xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${documentType === "PROFORMA"
              ? "bg-amber-600 hover:bg-amber-700 shadow-amber-500/10"
              : "bg-sky-600 hover:bg-sky-700 shadow-sky-500/10"
              }`}
          >
            {saving
              ? "Saving..."
              : isEdit
                ? documentType === "PROFORMA"
                  ? "Update Proforma Invoice"
                  : "Update Tax Invoice"
                : documentType === "PROFORMA"
                  ? "Save & Generate Proforma"
                  : "Save & Generate Invoice"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
