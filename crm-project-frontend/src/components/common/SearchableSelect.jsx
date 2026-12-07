import { useMemo, useState, useEffect, useRef } from "react";
import Select from "react-select";
import { getValidAccessToken } from "../../utils/authUtils";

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
 * Keeps typed search queries visible inside the input, filters loaded items,
 * and optionally performs debounced server-side search via `searchUrl`.
 */
export default function SearchableSelect({
  items = [],
  value = "",
  onChange,
  getOptionValue = (item) => item?.id ?? "",
  getOptionLabel = (item) => String(item?.name ?? item?.label ?? ""),
  getSearchText,
  searchUrl = "",
  searchLimit = 50,
  minSearchChars = 2,
  loading = false,
  disabled = false,
  clearable = true,
  fallbackItem = null,
  placeholder = "Type to search...",
  noOptionsText = "No matching records found",
  inputId,
  accent = "blue",
}) {
  const [inputValue, setInputValue] = useState("");
  const [remoteItems, setRemoteItems] = useState([]);
  const [searching, setSearching] = useState(false);
  const selectedCacheRef = useRef(new Map());

  useEffect(() => {
    const query = inputValue.trim();
    if (!searchUrl || query.length < minSearchChars) {
      setRemoteItems([]);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const token = getValidAccessToken();
        const sep = searchUrl.includes("?") ? "&" : "?";
        const url = `${searchUrl}${sep}search=${encodeURIComponent(query)}&limit=${searchLimit}`;
        const res = await fetch(url, {
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = await res.json();
        const list = Array.isArray(data?.results)
          ? data.results
          : Array.isArray(data)
          ? data
          : [];
        setRemoteItems(list);
      } catch (err) {
        if (err?.name !== "AbortError") {
          setRemoteItems([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [inputValue, searchUrl, searchLimit, minSearchChars]);

  const mergedItems = useMemo(() => {
    const seen = new Set();
    const out = [];
    const appendItem = (item) => {
      const key = String(getOptionValue(item));
      if (!key || seen.has(key)) return;
      seen.add(key);
      out.push(item);
    };
    items.forEach(appendItem);
    remoteItems.forEach(appendItem);
    selectedCacheRef.current.forEach(appendItem);
    return out;
  }, [items, remoteItems, getOptionValue]);

  const options = useMemo(
    () =>
      mergedItems.map((item) => {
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
    [mergedItems, getOptionValue, getOptionLabel, getSearchText]
  );

  const selectedOption = useMemo(() => {
    if (value === null || value === undefined || value === "") return null;
    const strVal = String(value);
    const matched = options.find((opt) => opt.value === strVal);
    if (matched) return matched;
    const cached = selectedCacheRef.current.get(strVal);
    if (cached) {
      return {
        value: strVal,
        label: getOptionLabel(cached),
        item: cached,
      };
    }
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
      isLoading={loading || searching}
      options={options}
      value={selectedOption}
      inputValue={inputValue}
      onInputChange={(val, meta) => {
        if (meta?.action === "input-change") {
          setInputValue(val);
        } else if (meta?.action === "menu-close" || meta?.action === "set-value") {
          setInputValue("");
        }
      }}
      onChange={(selected) => {
        setInputValue("");
        if (!onChange) return;
        if (!selected) {
          onChange("", null);
          return;
        }
        if (selected.item) {
          selectedCacheRef.current.set(String(selected.value), selected.item);
        }
        onChange(selected.value, selected.item || null);
      }}
      filterOption={(option, rawInput) => {
        const query = (rawInput || "").trim().toLowerCase();
        if (!query) return true;
        return (
          option.data?.searchText?.includes(query) ||
          option.label.toLowerCase().includes(query)
        );
      }}
      placeholder={loading ? "Loading options..." : placeholder}
      noOptionsMessage={() =>
        loading || searching ? "Searching..." : noOptionsText
      }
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
