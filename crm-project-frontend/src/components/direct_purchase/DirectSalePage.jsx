import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Base from "../Base";
import TableView from "../TableView";
import AdvancedTableFilter from "../AdvancedTableFilter";
import RecordViewer from "../RecordViewer";
import DirectSaleForm from "./DirectSaleForm";
import {
  MdAdd,
  MdEdit,
  MdDelete,
  MdFilterList,
  MdZoomIn,
  MdDownload,
} from "react-icons/md";
import Swal from "sweetalert2";
import { useUserRole } from "../../hooks/useAuth";
import { exportToExcel, formatExcelDate } from "../../utils/excelExport";
import { getValidAccessToken } from "../../utils/authUtils";

export default function DirectSalePage() {
  const BASE_API = (import.meta.env.VITE_BASE_API_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");
  const { hasPermission } = useUserRole(BASE_API);

  const canCreate =
    hasPermission("leads", "create") ||
    hasPermission("inventory", "create") ||
    hasPermission("customers", "create");
  const canEdit =
    hasPermission("leads", "edit") || hasPermission("inventory", "edit");
  const canDelete =
    hasPermission("leads", "delete") || hasPermission("inventory", "delete");

  const token = useMemo(() => getValidAccessToken() || "", []);

  const [allRows, setAllRows] = useState([]);
  const [filteredData, setFilteredData] = useState([]);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Quick Filter matching FollowUp.jsx
  const [filterType, setFilterType] = useState("all"); // all | existing | walkin | cash | online
  const [showFilterDropdown, setShowFilterDropdown] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [totalPages, setTotalPages] = useState(1);

  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingSale, setEditingSale] = useState(null);
  const [viewOpen, setViewOpen] = useState(false);
  const [selectedSale, setSelectedSale] = useState(null);

  const filterOptions = [
    { value: "all", label: "All Records" },
    { value: "existing", label: "Already Customers" },
    { value: "walkin", label: "Walk-in Customers" },
    { value: "cash", label: "Cash Payments" },
    { value: "online", label: "Online Payments" },
  ];

  const currentFilterLabel =
    filterOptions.find((f) => f.value === filterType)?.label || "All Records";

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const authToken = getValidAccessToken() || token;
      const res = await fetch(`${BASE_API}/inventory/direct-sales/?limit=1000`, {
        headers: {
          "Content-Type": "application/json",
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
      });
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`${res.status} ${res.statusText}${body ? ` - ${body}` : ""}`);
      }
      const data = await res.json();
      const list = Array.isArray(data?.results)
        ? data.results
        : Array.isArray(data)
        ? data
        : [];
      setAllRows(list);
      setFilteredData(list);
      setRows(list);
      setTotalPages(Math.max(1, Math.ceil(list.length / itemsPerPage)));
    } catch (err) {
      setError(err.message || String(err));
      setAllRows([]);
      setFilteredData([]);
      setRows([]);
      setTotalPages(1);
    } finally {
      setLoading(false);
    }
  }, [BASE_API, token, itemsPerPage]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    let dataset = filteredData;
    if (filterType === "existing") {
      dataset = dataset.filter((r) => Boolean(r.is_existing_customer || r.customer));
    } else if (filterType === "walkin") {
      dataset = dataset.filter((r) => !r.is_existing_customer && !r.customer);
    } else if (filterType === "cash") {
      dataset = dataset.filter((r) => (r.payment_mode || "cash").toLowerCase() === "cash");
    } else if (filterType === "online") {
      dataset = dataset.filter((r) => (r.payment_mode || "").toLowerCase() === "online");
    }
    setRows(dataset);
    setTotalPages(Math.max(1, Math.ceil(dataset.length / itemsPerPage)));
    setCurrentPage(1);
  }, [filteredData, filterType, itemsPerPage]);

  const currentPageData = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return rows.slice(start, start + itemsPerPage);
  }, [rows, currentPage, itemsPerPage]);

  const kpis = useMemo(() => {
    return rows.reduce(
      (acc, r) => {
        acc.count += 1;
        acc.totalQty += parseFloat(r.quantity || 0) || 0;
        acc.totalRevenue += parseFloat(r.total_amount || 0) || 0;
        if (r.is_existing_customer || r.customer) acc.existingCount += 1;
        return acc;
      },
      { count: 0, totalQty: 0, totalRevenue: 0, existingCount: 0 }
    );
  }, [rows]);

  const formatNumber = (num) => String(num).padStart(2, "0");

  const formatDate = (dateStr) => {
    if (!dateStr) return "-";
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return `${day}-${month}-${year}`;
  };

  const handleDelete = useCallback(
    async (sale) => {
      const confirm = await Swal.fire({
        title: `Delete ${sale.sale_number || "Direct Sell"}?`,
        text: `This will restore ${sale.quantity} ${sale.item_unit || "units"} of "${sale.item_name}" back into inventory.`,
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "Yes, Delete & Restore Stock",
        confirmButtonColor: "#e11d48",
        cancelButtonColor: "#64748b",
      });
      if (!confirm.isConfirmed) return;

      try {
        const authToken = getValidAccessToken() || token;
        const res = await fetch(`${BASE_API}/inventory/direct-sales/${sale.id}/`, {
          method: "DELETE",
          headers: {
            ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
          },
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || errData.detail || "Failed to delete record");
        }
        Swal.fire({
          icon: "success",
          title: "Deleted",
          text: "Direct sell removed and inventory stock restored.",
          timer: 1400,
          showConfirmButton: false,
        });
        fetchData();
      } catch (err) {
        Swal.fire("Error", err.message || "Could not delete direct sell.", "error");
      }
    },
    [BASE_API, token, fetchData]
  );

  const handleExportExcel = () => {
    const dataToExport = rows && rows.length > 0 ? rows : allRows;
    if (!dataToExport.length) return;
    const formatted = dataToExport.map((r, i) => ({
      "Sr No": i + 1,
      "Sale No": r.sale_number || `DS-${r.id}`,
      "Sale Date": formatExcelDate(r.sale_date),
      "Customer Type": r.is_existing_customer || r.customer ? "Already Customer" : "Walk-in",
      "Customer Name": r.customer_name || "-",
      "Contact Number": r.contact_number || "-",
      "Product / Item": r.item_name || "-",
      "Item Code": r.item_code || "-",
      "Quantity": parseFloat(r.quantity || 0),
      "Unit": r.item_unit || "-",
      "Unit Price (₹)": parseFloat(r.unit_price || 0),
      "Total Amount (₹)": parseFloat(r.total_amount || 0),
      "Payment Mode": r.payment_mode_display || r.payment_mode || "-",
      "Notes": r.notes || "-",
      "Created By": r.created_by_name || "-",
    }));
    exportToExcel({
      data: formatted,
      fileName: "Direct_Sell",
      sheetName: "Direct Sell",
    });
  };

  const columns = useMemo(
    () => [
      {
        key: "sr",
        label: "#",
        render: (_, idx) => (
          <span className="text-slate-400 font-medium text-[10px] py-0.5 block">
            {(currentPage - 1) * itemsPerPage + (idx + 1)}
          </span>
        ),
        className: "w-8 text-center",
      },
      {
        key: "sale_number",
        label: "Sale No",
        render: (r) => (
          <span
            className="font-mono font-semibold text-sky-600 text-xs whitespace-nowrap block"
            title={r.sale_number || ""}
          >
            {r.sale_number || `DS-${r.id}`}
          </span>
        ),
        className: "w-28 whitespace-nowrap",
      },
      {
        key: "sale_date",
        label: "Sale Date",
        render: (r) => (
          <span className="text-xs font-semibold text-slate-700 whitespace-nowrap block">
            {formatDate(r.sale_date)}
          </span>
        ),
        className: "w-28 whitespace-nowrap",
      },
      {
        key: "customer_name",
        label: "Customer Name",
        render: (r) => {
          const isExisting = Boolean(r.is_existing_customer || r.customer);
          return (
            <div className="max-w-[170px] mx-auto">
              <span
                className="text-slate-800 font-medium text-xs block truncate cursor-default"
                title={r.customer_name || ""}
              >
                {r.customer_name || "-"}
              </span>
              <span
                className={`inline-block mt-0.5 px-2 py-0.2 rounded-full text-[9px] font-bold uppercase tracking-wider ${
                  isExisting
                    ? "bg-blue-50 text-blue-600"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {isExisting
                  ? r.customer_code
                    ? `Customer · ${r.customer_code}`
                    : "Already Customer"
                  : "Walk-in"}
              </span>
            </div>
          );
        },
        className: "min-w-[140px] max-w-[180px]",
      },
      {
        key: "contact_number",
        label: "Mobile",
        render: (r) => (
          <span className="text-slate-700 text-xs font-medium whitespace-nowrap block">
            {r.contact_number || "-"}
          </span>
        ),
        className: "w-28 whitespace-nowrap",
      },
      {
        key: "item_name",
        label: "Product",
        render: (r) => (
          <div className="max-w-[170px] mx-auto">
            <span
              className="text-slate-800 font-medium text-xs block truncate cursor-default"
              title={r.item_name || ""}
            >
              {r.item_name || "-"}
            </span>
            {r.item_code && (
              <span className="text-[10px] font-mono text-slate-400 block truncate">
                {r.item_code}
              </span>
            )}
          </div>
        ),
        className: "min-w-[140px] max-w-[180px]",
      },
      {
        key: "quantity",
        label: "Qty",
        render: (r) => (
          <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-600 whitespace-nowrap">
            {parseFloat(r.quantity || 0)} {r.item_unit || ""}
          </span>
        ),
        className: "w-24 whitespace-nowrap",
      },
      {
        key: "unit_price",
        label: "Price (₹)",
        render: (r) => (
          <span className="text-slate-700 text-xs font-medium whitespace-nowrap block">
            ₹{parseFloat(r.unit_price || 0).toLocaleString("en-IN")}
          </span>
        ),
        className: "w-24 whitespace-nowrap",
      },
      {
        key: "total_amount",
        label: "Total (₹)",
        render: (r) => (
          <span className="text-emerald-700 text-xs font-bold whitespace-nowrap block">
            ₹{parseFloat(r.total_amount || 0).toLocaleString("en-IN")}
          </span>
        ),
        className: "w-24 whitespace-nowrap",
      },
      {
        key: "payment_mode",
        label: "Payment",
        render: (r) => {
          const isOnline = (r.payment_mode || "").toLowerCase() === "online";
          return (
            <span
              className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider whitespace-nowrap inline-block ${
                isOnline
                  ? "bg-blue-100 text-blue-700"
                  : "bg-emerald-100 text-emerald-700"
              }`}
            >
              {r.payment_mode_display || r.payment_mode || "Cash"}
            </span>
          );
        },
        className: "w-24 whitespace-nowrap",
      },
    ],
    [currentPage, itemsPerPage]
  );

  const actionsRenderer = useCallback(
    (row) => (
      <div className="flex items-center justify-center gap-1.5 whitespace-nowrap">
        <button
          onClick={() => {
            setSelectedSale(row);
            setViewOpen(true);
          }}
          className="p-1 bg-sky-50 hover:bg-sky-100 text-sky-600 hover:text-sky-700 rounded transition-all duration-150 text-sm shadow-sm cursor-pointer"
          title="View Direct Sell Details"
        >
          <MdZoomIn />
        </button>

        {canEdit && (
          <button
            onClick={() => {
              setEditingSale(row);
              setShowForm(true);
            }}
            className="p-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 hover:text-emerald-700 rounded transition-all duration-150 text-sm shadow-sm cursor-pointer"
            title="Edit Direct Sell"
          >
            <MdEdit />
          </button>
        )}

        {canDelete && (
          <button
            onClick={() => handleDelete(row)}
            className="p-1 bg-rose-50 hover:bg-rose-100 text-rose-600 hover:text-rose-700 rounded transition-all duration-150 text-sm shadow-sm cursor-pointer"
            title="Delete & Restore Stock"
          >
            <MdDelete />
          </button>
        )}
      </div>
    ),
    [canEdit, canDelete, handleDelete]
  );

  return (
    <Base title="">
      <div className="w-full space-y-4 font-sans antialiased text-slate-800 pt-1 sm:pt-2 px-1">
        {/* HEADER BLOCK WITH THE BLUE VERTICAL ACCENT LINE (Matched to Follow-up Management) */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-1 pt-1">
          <div className="flex items-center gap-3">
            <span className="w-1.5 h-10 bg-sky-600 rounded-full block shrink-0"></span>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 leading-tight">
                Direct Sell Management
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {loading
                  ? "Synchronizing outlet sales records..."
                  : `${rows.length} direct sell record(s) found`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            {/* Quick Filter Dropdown */}
            <div className="relative">
              <button
                onClick={() => setShowFilterDropdown(!showFilterDropdown)}
                className="px-2.5 sm:px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors flex items-center gap-1.5 shadow-xs whitespace-nowrap cursor-pointer"
              >
                <MdFilterList className="text-slate-400" />
                {currentFilterLabel}
              </button>

              {showFilterDropdown && (
                <>
                  <div
                    className="fixed inset-0 z-20 cursor-default"
                    onClick={() => setShowFilterDropdown(false)}
                  />
                  <div className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-48 bg-white rounded-lg shadow-lg border border-slate-200 py-1 z-30">
                    {filterOptions.map((option) => (
                      <button
                        key={option.value}
                        onClick={() => {
                          setFilterType(option.value);
                          setShowFilterDropdown(false);
                          setCurrentPage(1);
                        }}
                        className={`w-full text-left px-4 py-2 text-xs hover:bg-slate-50 transition-colors ${
                          filterType === option.value
                            ? "bg-blue-50 text-blue-600 font-medium"
                            : "text-slate-700"
                        }`}
                      >
                        {option.label}
                        {filterType === option.value && (
                          <span className="float-right text-blue-600">✓</span>
                        )}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Advanced Filter Button */}
            <button
              onClick={() => setIsFilterOpen(true)}
              className="px-2.5 sm:px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors flex items-center gap-1.5 shadow-xs whitespace-nowrap cursor-pointer"
            >
              <MdFilterList className="text-slate-400" />
              Filter
            </button>

            {/* Export Button */}
            <button
              onClick={handleExportExcel}
              className="px-2.5 sm:px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 hover:text-emerald-700 hover:border-emerald-200 transition-colors flex items-center gap-1.5 shadow-xs whitespace-nowrap cursor-pointer"
              title="Export Direct Sell Records to Excel"
            >
              <MdDownload className="text-emerald-600 text-sm" />
              Export
            </button>

            {canCreate && (
              <button
                onClick={() => {
                  setEditingSale(null);
                  setShowForm(true);
                }}
                className="px-3 sm:px-4 py-1.5 bg-sky-600 text-white text-xs font-semibold rounded-lg hover:bg-sky-700 transition-colors shadow-2xs shadow-sky-500/10 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <MdAdd className="text-sm" />
                Add Direct Sell
              </button>
            )}
          </div>
        </div>

        {/* 4 SUMMARY STAT CARDS (Exact match to FollowUp.jsx) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200/80 shadow-2xs">
            <span className="text-[10px] text-slate-400 font-medium block uppercase tracking-wider">
              Total Direct Sells
            </span>
            <span className="text-xs sm:text-[13px] font-bold text-slate-900 block mt-0.5">
              {formatNumber(kpis.count)} records
            </span>
            <span className="text-[10px] text-slate-400 font-normal block mt-0.5">
              All counter sale records
            </span>
          </div>

          <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200/80 shadow-2xs">
            <span className="text-[10px] text-slate-400 font-medium block uppercase tracking-wider">
              Inventory Sold
            </span>
            <span className="text-xs sm:text-[13px] font-bold text-sky-700 block mt-0.5">
              {kpis.totalQty.toLocaleString("en-IN")} units
            </span>
            <span className="text-[10px] text-sky-600 font-medium block mt-0.5">
              Deducted from stock
            </span>
          </div>

          <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200/80 shadow-2xs">
            <span className="text-[10px] text-slate-400 font-medium block uppercase tracking-wider">
              Already Customers
            </span>
            <span className="text-xs sm:text-[13px] font-bold text-amber-700 block mt-0.5">
              {formatNumber(kpis.existingCount)} orders
            </span>
            <span className="text-[10px] text-amber-600 font-medium block mt-0.5">
              Existing customer purchases
            </span>
          </div>

          <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200/80 shadow-2xs">
            <span className="text-[10px] text-slate-400 font-medium block uppercase tracking-wider">
              Total Revenue
            </span>
            <span className="text-xs sm:text-[13px] font-bold text-emerald-700 block mt-0.5">
              ₹{kpis.totalRevenue.toLocaleString("en-IN")}
            </span>
            <span className="text-[10px] text-emerald-600 font-medium block mt-0.5">
              Direct outlet sales
            </span>
          </div>
        </div>

        {/* DATA TABLE COMPONENT */}
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
          <TableView
            columns={columns}
            rows={currentPageData}
            loading={loading}
            error={error}
            page={currentPage}
            totalPages={totalPages}
            onPageChange={(p) => setCurrentPage(p)}
            pageSize={itemsPerPage}
            actions={actionsRenderer}
            emptyMessage="No direct sell records found"
          />
        </div>
      </div>

      {/* ADVANCED FILTER DRAWER - PORTAL TO BODY */}
      {typeof document !== "undefined" &&
        createPortal(
          <>
            {isFilterOpen && (
              <div
                className="fixed inset-0 w-screen h-screen bg-black/40 z-[9999]"
                onClick={() => setIsFilterOpen(false)}
              />
            )}

            <div
              className={`fixed top-0 right-0 h-screen w-full max-w-[380px] sm:w-[380px] bg-white shadow-2xl z-[10000] flex flex-col transition-transform duration-300 ease-in-out ${
                isFilterOpen ? "translate-x-0" : "translate-x-full"
              }`}
            >
              <div className="flex items-center justify-between p-5 border-b border-slate-200 flex-shrink-0">
                <h3 className="text-lg font-bold text-slate-900">Advanced Filters</h3>
                <button
                  onClick={() => setIsFilterOpen(false)}
                  className="text-slate-400 hover:text-slate-600 text-2xl font-bold p-1 cursor-pointer"
                >
                  ×
                </button>
              </div>
              <div className="p-5 overflow-y-auto flex-1">
                <AdvancedTableFilter
                  data={allRows}
                  onFilter={setFilteredData}
                  setItemsPerPage={setItemsPerPage}
                  columns={columns}
                />
              </div>
            </div>
          </>,
          document.body
        )}

      <RecordViewer
        isOpen={viewOpen}
        onClose={() => {
          setViewOpen(false);
          setSelectedSale(null);
        }}
        record={selectedSale}
        title="Direct Sell Details"
      />

      <DirectSaleForm
        open={showForm}
        onClose={() => {
          setShowForm(false);
          setEditingSale(null);
        }}
        directSale={editingSale}
        baseApi={BASE_API}
        token={token}
        onSuccess={() => {
          fetchData();
        }}
      />
    </Base>
  );
}
