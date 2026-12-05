import { useCallback } from "react";
import SearchableSelect from "./SearchableSelect";

function buildCustomerSearchText(c) {
  const primaryName = c.company_name || c.name || "Customer";
  const code = c.customer_code || `#${c.id}`;
  const phone = c.phone_number || c.mobile_number || c.contact_number || c.phone || "";
  const city = c.city || "";
  return `${primaryName} ${c.name || ""} ${c.company_name || ""} ${code} ${phone} ${city}`.toLowerCase();
}

function defaultFormatLabel(c) {
  const primaryName = c.company_name || c.name || "Customer";
  const code = c.customer_code || `#${c.id}`;
  return `${primaryName} (${code})`;
}

/**
 * Reusable searchable customer dropdown built on SearchableSelect.
 */
export default function SearchableCustomerSelect({
  customers = [],
  value = "",
  onChange,
  loading = false,
  disabled = false,
  clearable = true,
  fallbackCustomer = null,
  formatLabel = defaultFormatLabel,
  placeholder = "Type to search customer name...",
  inputId = "customer-searchable-select",
  accent = "blue",
}) {
  const getCustomerValue = useCallback((c) => c?.id ?? "", []);
  const getCustomerLabel = useCallback((c) => formatLabel(c), [formatLabel]);

  return (
    <SearchableSelect
      inputId={inputId}
      items={customers}
      value={value}
      onChange={onChange}
      getOptionValue={getCustomerValue}
      getOptionLabel={getCustomerLabel}
      getSearchText={buildCustomerSearchText}
      loading={loading}
      disabled={disabled}
      clearable={clearable}
      fallbackItem={
        fallbackCustomer
          ? { ...fallbackCustomer, id: fallbackCustomer.id ?? value }
          : null
      }
      placeholder={loading ? "Loading customers..." : placeholder}
      noOptionsText={loading ? "Loading customers..." : "No matching customers found"}
      accent={accent}
    />
  );
}
