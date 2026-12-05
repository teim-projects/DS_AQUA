import { useMemo } from "react";
import Select from "react-select";

const ACCENT_MAP = {
  blue: {
    border: "#3b82f6",
    ring: "0 0 0 2px rgba(59, 130, 246, 0.25)",
  },
  sky: {
    border: "#0ea5e9",
    ring: "0 0 0 1px #0ea5e9",
  },
};

/**
 * Reusable searchable select backed by react-select.
 * Keeps typed search queries visible inside the input and filters matching items in real time.
 */
export default function SearchableSelect({
  items = [],
  value = "",
  onChange,
  getOptionValue = (item) => item?.id ?? "",
  getOptionLabel = (item) => String(item?.name ?? item?.label ?? ""),
  getSearchText,
  loading = false,
  disabled = false,
  clearable = true,
  fallbackItem = null,
  placeholder = "Type to search...",
  noOptionsText = "No matching records found",
  inputId,
  accent = "blue",
}) {
  const options = useMemo(
    () =>
      items.map((item) => {
        const label = getOptionLabel(item);
        const searchText = getSearchText
          ? String(getSearchText(item) || "").toLowerCase()
          : String(label || "").toLowerCase();
        return {
          value: String(getOptionValue(item)),
          label,
          searchText,
          item,
        };
      }),
    [items, getOptionValue, getOptionLabel, getSearchText]
  );

  const selectedOption = useMemo(() => {
    if (value === null || value === undefined || value === "") return null;
    const strVal = String(value);
    const matched = options.find((opt) => opt.value === strVal);
    if (matched) return matched;
    if (fallbackItem) {
      return {
        value: strVal,
        label: getOptionLabel(fallbackItem),
        item: fallbackItem,
      };
    }
    return null;
  }, [value, options, fallbackItem, getOptionLabel]);

  const colors = ACCENT_MAP[accent] || ACCENT_MAP.blue;

  return (
    <Select
      inputId={inputId}
      isSearchable
      isClearable={clearable && !disabled}
      isDisabled={disabled}
      isLoading={loading}
      options={options}
      value={selectedOption}
      onChange={(selected) => {
        if (!onChange) return;
        if (!selected) {
          onChange("", null);
          return;
        }
        onChange(selected.value, selected.item || null);
      }}
      filterOption={(option, inputValue) => {
        const query = (inputValue || "").trim().toLowerCase();
        if (!query) return true;
        return (
          option.data?.searchText?.includes(query) ||
          option.label.toLowerCase().includes(query)
        );
      }}
      placeholder={loading ? "Loading options..." : placeholder}
      noOptionsMessage={() => (loading ? "Loading options..." : noOptionsText)}
      className="text-sm"
      styles={{
        control: (base, state) => ({
          ...base,
          minHeight: "38px",
          borderColor: state.isFocused ? colors.border : "#e2e8f0",
          borderRadius: "0.5rem",
          boxShadow: state.isFocused ? colors.ring : "none",
          backgroundColor: state.isDisabled ? "#f8fafc" : "#ffffff",
          "&:hover": { borderColor: state.isFocused ? colors.border : "#cbd5e1" },
        }),
        menu: (base) => ({
          ...base,
          zIndex: 60,
        }),
      }}
    />
  );
}
