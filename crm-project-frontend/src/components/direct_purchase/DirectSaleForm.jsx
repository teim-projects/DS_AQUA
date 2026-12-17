import React, { useState, useEffect, useMemo } from "react";
import { RxCross2 } from "react-icons/rx";
import Swal from "sweetalert2";
import SearchableCustomerSelect from "../common/SearchableCustomerSelect";
import SearchableSelect from "../common/SearchableSelect";
import { getValidAccessToken } from "../../utils/authUtils";

export default function DirectSaleForm({
  open,
  onClose,
  onSuccess,
  directSale = null,
  baseApi,
  token,
}) {
  const BASE_API = (baseApi || import.meta.env.VITE_BASE_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
  const effectiveToken = token || getValidAccessToken() || "";

  const [formData, setFormData] = useState({
    is_existing_customer: false,
    customer: "",
    customer_name: "",
    contact_number: "",
    item: "",
    quantity: "1",
    unit_price: "",
    payment_mode: "cash",
    sale_date: new Date().toISOString().split("T")[0],
    notes: "",
  });

  const [customers, setCustomers] = useState([]);
  const [loadingCustomers, setLoadingCustomers] = useState(false);
  const [inventoryItems, setInventoryItems] = useState([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;

    const headers = {
      "Content-Type": "application/json",
      ...(effectiveToken ? { Authorization: `Bearer ${effectiveToken}` } : {}),
    };

    setLoadingItems(true);
    fetch(`${BASE_API}/inventory/items/?limit=1000`, { headers })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        const list = Array.isArray(data?.results)
          ? data.results
          : Array.isArray(data)
          ? data
          : [];
        setInventoryItems(list.filter((it) => it.is_active !== false));
      })
      .catch(() => setInventoryItems([]))
      .finally(() => setLoadingItems(false));

    setLoadingCustomers(true);
    fetch(`${BASE_API}/lead/customer/?limit=200`, { headers })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        const list = Array.isArray(data?.results)
          ? data.results
          : Array.isArray(data)
          ? data
          : [];
        setCustomers(list);
      })
      .catch(() => setCustomers([]))
      .finally(() => setLoadingCustomers(false));
  }, [open, BASE_API, effectiveToken]);

  useEffect(() => {
    if (!open) return;

    if (directSale) {
      setFormData({
        is_existing_customer: Boolean(directSale.is_existing_customer || directSale.customer),
        customer: directSale.customer ? String(directSale.customer) : "",
        customer_name: directSale.customer_name || "",
        contact_number: directSale.contact_number || "",
        item: directSale.item ? String(directSale.item) : "",
        quantity:
          directSale.quantity !== undefined && directSale.quantity !== null
            ? String(directSale.quantity)
            : "1",
        unit_price:
          directSale.unit_price !== undefined && directSale.unit_price !== null
            ? String(directSale.unit_price)
            : "",
        payment_mode: directSale.payment_mode || "cash",
        sale_date: directSale.sale_date || new Date().toISOString().split("T")[0],
        notes: directSale.notes || "",
      });
    } else {
      setFormData({
        is_existing_customer: false,
        customer: "",
        customer_name: "",
        contact_number: "",
        item: "",
        quantity: "1",
        unit_price: "",
        payment_mode: "cash",
        sale_date: new Date().toISOString().split("T")[0],
        notes: "",
      });
    }
  }, [open, directSale]);

  const selectedItem = useMemo(() => {
    if (!formData.item) return null;
    return inventoryItems.find((it) => String(it.id) === String(formData.item)) || null;
  }, [inventoryItems, formData.item]);

  const maxAllowedQty = useMemo(() => {
    if (!selectedItem) return null;
    const avail = parseFloat(selectedItem.available_stock || 0) || 0;
    if (directSale && String(directSale.item) === String(selectedItem.id)) {
      return avail + (parseFloat(directSale.quantity || 0) || 0);
    }
    return avail;
  }, [selectedItem, directSale]);

  const parsedQty = Math.max(0, parseFloat(formData.quantity || 0) || 0);
  const parsedPrice = Math.max(0, parseFloat(formData.unit_price || 0) || 0);
  const totalAmount = parsedQty * parsedPrice;

  const isInsufficientStock =
    selectedItem !== null && maxAllowedQty !== null && parsedQty > maxAllowedQty;

  const handleExistingCustomerToggle = (checked) => {
    setFormData((prev) => ({
      ...prev,
      is_existing_customer: checked,
      customer: checked ? prev.customer : "",
      customer_name: checked ? prev.customer_name : "",
      contact_number: checked ? prev.contact_number : "",
    }));
  };

  const handleCustomerSelect = (customerId, customerObj) => {
    if (!customerId) {
      setFormData((prev) => ({
        ...prev,
        customer: "",
        customer_name: "",
        contact_number: "",
      }));
      return;
    }
    const cust =
      customerObj || customers.find((c) => String(c.id) === String(customerId));
    const resolvedName = cust?.company_name || cust?.name || cust?.contact_person || "";
    const resolvedPhone =
      cust?.contact_number || cust?.mobile_number || cust?.phone_number || cust?.phone || "";
    setFormData((prev) => ({
      ...prev,
      customer: String(customerId),
      customer_name: resolvedName,
      contact_number: resolvedPhone,
    }));
  };

  const handleItemSelect = (itemId, itemObj) => {
    if (!itemId) {
      setFormData((prev) => ({
        ...prev,
        item: "",
        unit_price: "",
      }));
      return;
    }
    const chosen =
      itemObj || inventoryItems.find((it) => String(it.id) === String(itemId));
    setFormData((prev) => ({
      ...prev,
      item: String(itemId),
      unit_price:
        chosen?.unit_price !== undefined && chosen?.unit_price !== null
          ? String(chosen.unit_price)
          : prev.unit_price,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (formData.is_existing_customer && !formData.customer) {
      Swal.fire("Required", "Please select an existing customer.", "warning");
      return;
    }
    if (!formData.item) {
      Swal.fire("Required", "Please select a product from inventory.", "warning");
      return;
    }
    if (parsedQty <= 0) {
      Swal.fire("Invalid Quantity", "Quantity must be greater than 0.", "warning");
      return;
    }
    if (isInsufficientStock) {
      Swal.fire(
        "Insufficient Stock",
        `Only ${maxAllowedQty} ${selectedItem?.unit || "units"} available in inventory for "${selectedItem?.name}".`,
        "warning"
      );
      return;
    }

    setSaving(true);
    try {
      const payload = {
        is_existing_customer: formData.is_existing_customer,
        customer:
          formData.is_existing_customer && formData.customer
            ? Number(formData.customer)
            : null,
        customer_name: formData.customer_name.trim() || "DS_AQUA",
        contact_number: formData.contact_number.trim(),
        item: Number(formData.item),
        quantity: parsedQty,
        unit_price: parsedPrice,
        payment_mode: formData.payment_mode || "cash",
        sale_date: formData.sale_date || new Date().toISOString().split("T")[0],
        notes: formData.notes.trim(),
      };

      const url = directSale
        ? `${BASE_API}/inventory/direct-sales/${directSale.id}/`
        : `${BASE_API}/inventory/direct-sales/`;
      const method = directSale ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(effectiveToken ? { Authorization: `Bearer ${effectiveToken}` } : {}),
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          data.error ||
          data.detail ||
          Object.values(data).flat().join(" ") ||
          "Failed to save direct sell entry.";
        throw new Error(msg);
      }

      Swal.fire({
        icon: "success",
        title: directSale ? "Direct Sell Updated" : "Direct Sell Recorded",
        text: `${data.sale_number || ""} saved and inventory stock updated.`,
        timer: 1600,
        showConfirmButton: false,
      });

      if (onSuccess) onSuccess(data);
      onClose();
    } catch (err) {
      Swal.fire("Error", err.message || "Failed to save direct sell.", "error");
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-start sm:items-center justify-center z-50 p-3 sm:p-4 animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[92vh] flex flex-col relative overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header (Matched to AddLeadFollowUpForm.jsx) */}
        <div className="sticky top-0 bg-white z-10 border-b border-slate-100 px-4 sm:px-6 py-4 sm:py-5 flex justify-between items-center gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-1.5 h-8 bg-sky-600 rounded-full block shrink-0"></span>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 truncate">
                {directSale ? `Edit Direct Sell (${directSale.sale_number})` : "Add Direct Sell"}
              </h2>
              <p className="text-xs font-semibold text-slate-400 mt-0.5 truncate">
                Counter / outlet sale · Inventory stock deducts automatically
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            aria-label="Close"
          >
            <RxCross2 size={20} />
          </button>
        </div>

        {/* Form Body */}
        <form
          onSubmit={handleSubmit}
          className="px-4 sm:px-6 py-4 sm:py-5 overflow-y-auto flex-1 bg-white text-slate-800 space-y-6"
        >
          {/* CUSTOMER INFORMATION */}
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4 pb-1.5 border-b border-slate-200">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                CUSTOMER DETAILS
              </h3>

              {/* Top Checkbox: Already Customer */}
              <label className="inline-flex items-center gap-2 cursor-pointer select-none px-2.5 py-1 rounded-lg bg-blue-50/70 border border-blue-200/80 w-fit">
                <input
                  type="checkbox"
                  checked={formData.is_existing_customer}
                  onChange={(e) => handleExistingCustomerToggle(e.target.checked)}
                  className="w-3.5 h-3.5 rounded border-blue-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                />
                <span className="text-xs font-semibold text-blue-700">
                  Already Customer
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-600 mb-1.5 block">
                  {formData.is_existing_customer ? (
                    <>
                      Select Existing Customer <span className="text-red-500">*</span>
                    </>
                  ) : (
                    "Customer Name"
                  )}
                </label>

                {formData.is_existing_customer ? (
                  <SearchableCustomerSelect
                    customers={customers}
                    value={formData.customer}
                    onChange={handleCustomerSelect}
                    loading={loadingCustomers}
                    fallbackCustomer={
                      directSale?.customer
                        ? {
                            id: directSale.customer,
                            name: directSale.customer_name,
                            customer_code: directSale.customer_code,
                          }
                        : null
                    }
                    placeholder="Search existing customer name..."
                    accent="sky"
                  />
                ) : (
                  <input
                    type="text"
                    value={formData.customer_name}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, customer_name: e.target.value }))
                    }
                    placeholder="Optional (defaults to DS_AQUA)"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-hidden focus:ring-1 focus:ring-blue-500 bg-white text-sm h-[38px]"
                  />
                )}
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 mb-1.5 block">
                  Mobile / Number
                </label>
                <input
                  type="text"
                  value={formData.contact_number}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, contact_number: e.target.value }))
                  }
                  placeholder="Enter mobile number..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-hidden focus:ring-1 focus:ring-blue-500 bg-white text-sm h-[38px]"
                />
              </div>
            </div>
          </div>

          {/* PRODUCT & PRICING */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-4 pb-1.5 border-b border-slate-200">
              INVENTORY PRODUCT & PRICING
            </h3>

            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-600 mb-1.5 block">
                  Product (Inventory Item) <span className="text-red-500">*</span>
                </label>
                <SearchableSelect
                  inputId="direct-sale-inventory-item"
                  items={inventoryItems}
                  value={formData.item}
                  onChange={handleItemSelect}
                  getOptionValue={(it) => it?.id ?? ""}
                  getOptionLabel={(it) =>
                    `${it.name}${it.item_code ? ` [${it.item_code}]` : ""} — Qty: ${it.available_stock} ${it.unit || "Pcs"}`
                  }
                  getSearchText={(it) =>
                    `${it.name || ""} ${it.item_code || ""} ${it.category || ""} ${it.hsn_sac_code || ""}`
                  }
                  loading={loadingItems}
                  fallbackItem={
                    directSale?.item
                      ? {
                          id: directSale.item,
                          name: directSale.item_name || `Item #${directSale.item}`,
                          item_code: directSale.item_code || "",
                          available_stock: directSale.item_available_stock ?? 0,
                          unit: directSale.item_unit || "Pcs",
                        }
                      : null
                  }
                  placeholder="Search inventory product & available stock..."
                  noOptionsText="No matching inventory items found"
                  accent="sky"
                />

                {selectedItem && (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/80 text-xs">
                    <span className="text-slate-600 font-medium">
                      Available Stock:{" "}
                      <strong
                        className={
                          (maxAllowedQty || 0) <= 0 ? "text-rose-600" : "text-emerald-700"
                        }
                      >
                        {selectedItem.available_stock} {selectedItem.unit}
                      </strong>
                      {directSale && String(directSale.item) === String(selectedItem.id) && (
                        <span className="text-[10px] text-slate-400 ml-1">
                          (Max editable: {maxAllowedQty} {selectedItem.unit})
                        </span>
                      )}
                    </span>
                    <span className="text-slate-600 font-medium">
                      Inventory Price:{" "}
                      <strong className="text-slate-900">
                        ₹{parseFloat(selectedItem.unit_price || 0).toLocaleString("en-IN")}
                      </strong>
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs font-semibold text-slate-600 mb-1.5 block">
                    Quantity {selectedItem?.unit ? `(${selectedItem.unit})` : ""}{" "}
                    <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={formData.quantity}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, quantity: e.target.value }))
                    }
                    placeholder="1"
                    required
                    className={`w-full px-3 py-2 rounded-lg border text-sm h-[38px] focus:outline-hidden focus:ring-1 ${
                      isInsufficientStock
                        ? "border-rose-400 focus:ring-rose-500 bg-rose-50/40"
                        : "border-slate-200 focus:ring-blue-500 bg-white"
                    }`}
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-600 mb-1.5 block">
                    Price per Unit (₹) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={formData.unit_price}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, unit_price: e.target.value }))
                    }
                    placeholder="0.00"
                    required
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-hidden focus:ring-1 focus:ring-blue-500 bg-white text-sm h-[38px]"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-600 mb-1.5 block">
                    Sale Date
                  </label>
                  <input
                    type="date"
                    value={formData.sale_date}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, sale_date: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-hidden focus:ring-1 focus:ring-blue-500 bg-white text-sm h-[38px]"
                  />
                </div>
              </div>

              {isInsufficientStock && (
                <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                  Entered quantity ({parsedQty}) exceeds available stock ({maxAllowedQty}{" "}
                  {selectedItem?.unit}).
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <div>
                  <label className="text-xs font-semibold text-slate-600 mb-1.5 block">
                    Payment Mode
                  </label>
                  <select
                    value={formData.payment_mode}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, payment_mode: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-hidden focus:ring-1 focus:ring-blue-500 bg-white text-sm h-[38px] cursor-pointer"
                  >
                    <option value="cash">Cash</option>
                    <option value="online">Online</option>
                  </select>
                </div>

                <div className="px-3.5 py-2 rounded-lg bg-emerald-50 border border-emerald-200/80 flex items-center justify-between h-[38px]">
                  <span className="text-xs font-semibold text-emerald-800">Total Amount</span>
                  <span className="text-sm font-bold text-emerald-700">
                    ₹{totalAmount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 mb-1.5 block">
                  Notes / Remarks
                </label>
                <textarea
                  rows={2}
                  value={formData.notes}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, notes: e.target.value }))
                  }
                  placeholder="Optional notes..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-hidden focus:ring-1 focus:ring-blue-500 bg-white text-sm"
                />
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="pt-4 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="w-full sm:w-auto px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || isInsufficientStock}
              className="w-full sm:w-auto px-5 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
            >
              {saving
                ? "Saving..."
                : directSale
                ? "Update Direct Sell"
                : "Save Direct Sell"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
