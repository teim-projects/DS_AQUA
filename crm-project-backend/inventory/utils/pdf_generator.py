from decimal import Decimal
from django.template.loader import render_to_string

from invoice_billing.utils.pdf_generator import (
    DEFAULT_COMPANY_ADDRESS,
    DEFAULT_COMPANY_EMAIL,
    DEFAULT_COMPANY_PHONE,
    _parse_company_address_parts,
    amount_to_indian_words,
    get_static_logo_and_signature,
)

try:
    from weasyprint import HTML, default_url_fetcher
except Exception:
    HTML = None
    default_url_fetcher = None


def _get_user_name(user):
    if not user:
        return "Admin"
    full = ""
    if hasattr(user, "get_full_name") and callable(user.get_full_name):
        try:
            full = user.get_full_name()
        except Exception:
            pass
    if not full:
        full = f"{getattr(user, 'first_name', '')} {getattr(user, 'last_name', '')}".strip()
    return full or getattr(user, "email", None) or getattr(user, "mobile_no", None) or str(user)


def _render_pdf(template_name, context):
    if HTML is None:
        raise RuntimeError("WeasyPrint is not installed or unavailable on this system.")

    html_string = render_to_string(template_name, context)

    def safe_url_fetcher(url, *args, **kwargs):
        if url.startswith("data:") and default_url_fetcher is not None:
            return default_url_fetcher(url, *args, **kwargs)
        return {"string": b"", "mime_type": "text/plain"}

    return HTML(string=html_string, url_fetcher=safe_url_fetcher).write_pdf()


def _base_company_context():
    logo_base64, signature_base64 = get_static_logo_and_signature()
    return {
        "company_name": "D S WATER TECH PVT LTD",
        "company_address": DEFAULT_COMPANY_ADDRESS,
        "company_address_parts": _parse_company_address_parts(DEFAULT_COMPANY_ADDRESS),
        "company_phone": DEFAULT_COMPANY_PHONE,
        "company_email": DEFAULT_COMPANY_EMAIL,
        "company_gstin": "27AALCD8065C1ZJ",
        "company_state": "27-Maharashtra",
        "logo_base64": logo_base64,
        "signature_base64": signature_base64,
    }


def build_purchase_order_pdf_context(po):
    items_qs = po.items.select_related("item").all()
    items_list = []
    total_qty = Decimal("0.00")
    total_received = Decimal("0.00")
    calc_subtotal = Decimal("0.00")
    calc_tax = Decimal("0.00")

    for it in items_qs:
        qty = Decimal(str(it.quantity or 0))
        rec_qty = Decimal(str(it.received_quantity or 0))
        rate = Decimal(str(it.unit_price or 0))
        tax_pct = Decimal(str(it.tax_percent or 0))
        line_sub = Decimal(str(it.total_price)) if it.total_price is not None else (qty * rate)
        line_tax = (line_sub * tax_pct / Decimal("100")).quantize(Decimal("0.01"))
        line_total = line_sub + line_tax

        total_qty += qty
        total_received += rec_qty
        calc_subtotal += line_sub
        calc_tax += line_tax

        items_list.append({
            "name": it.item.name if it.item else "Item",
            "item_code": it.item.item_code if it.item else "",
            "hsn_sac": (it.item.hsn_sac_code or "") if it.item else "",
            "capacity": (it.item.capacity or "") if it.item else "",
            "unit": it.item.unit if it.item else "Pcs",
            "quantity": qty,
            "received_quantity": rec_qty,
            "unit_price": rate,
            "tax_percent": tax_pct,
            "tax_amount": line_tax,
            "subtotal": line_sub,
            "total": line_total,
        })

    subtotal = Decimal(str(po.subtotal)) if po.subtotal else calc_subtotal
    tax_amount = Decimal(str(po.tax_amount)) if po.tax_amount else calc_tax
    total_amount = Decimal(str(po.total_amount)) if po.total_amount else (subtotal + tax_amount)

    vendor = po.vendor
    vendor_addr_parts = [
        getattr(vendor, "address", None),
        getattr(vendor, "city", None),
        getattr(vendor, "state", None),
        getattr(vendor, "pincode", None),
    ]
    vendor_full_address = ", ".join(str(p).strip() for p in vendor_addr_parts if p and str(p).strip())

    terms_lines = [
        line.strip().lstrip("•-*").strip()
        for line in (po.terms_and_conditions or "").splitlines()
        if line.strip()
    ]

    shipping_addr = (po.shipping_address or "").strip() or (
        "Manufacturing Plant: S No 156/5A, Belhekar Wasti, Manjari Bk, Hadapsar, Pune City, Maharashtra, India – 412307."
    )

    ctx = _base_company_context()
    ctx.update({
        "po": po,
        "vendor": vendor,
        "vendor_full_address": vendor_full_address,
        "shipping_address": shipping_addr,
        "items_list": items_list,
        "total_qty": total_qty,
        "total_received": total_received,
        "subtotal": subtotal,
        "tax_amount": tax_amount,
        "total_amount": total_amount,
        "amount_in_words": amount_to_indian_words(total_amount),
        "terms_lines": terms_lines,
        "status_display": po.get_status_display() if hasattr(po, "get_status_display") else po.status,
        "created_by_name": _get_user_name(po.created_by),
    })
    return ctx


def generate_purchase_order_pdf(po):
    """Generate Purchase Order PDF bytes using WeasyPrint."""
    context = build_purchase_order_pdf_context(po)
    return _render_pdf("pdf/purchase_order.html", context)


def build_grn_pdf_context(grn):
    from inventory.serializers import _resolve_grn_item_tax_percent

    items_qs = grn.items.select_related("item", "po_item").all()
    items_list = []
    total_ordered = Decimal("0.00")
    total_received = Decimal("0.00")
    total_accepted = Decimal("0.00")
    total_rejected = Decimal("0.00")
    subtotal = Decimal("0.00")
    total_tax = Decimal("0.00")
    total_with_gst = Decimal("0.00")

    for it in items_qs:
        ord_qty = Decimal(str(it.ordered_quantity or 0))
        rec_qty = Decimal(str(it.received_quantity or 0))
        acc_qty = Decimal(str(it.accepted_quantity or 0))
        rej_qty = Decimal(str(it.rejected_quantity or 0))
        unit_price = Decimal(str(it.unit_price or 0))
        tax_pct = _resolve_grn_item_tax_percent(it)
        acc_sub = (acc_qty * unit_price).quantize(Decimal("0.01"))
        line_tax = (acc_sub * tax_pct / Decimal("100")).quantize(Decimal("0.01"))
        line_total = acc_sub + line_tax

        total_ordered += ord_qty
        total_received += rec_qty
        total_accepted += acc_qty
        total_rejected += rej_qty
        subtotal += acc_sub
        total_tax += line_tax
        total_with_gst += line_total

        items_list.append({
            "name": it.item.name if it.item else "Item",
            "item_code": it.item.item_code if it.item else "",
            "unit": it.item.unit if it.item else "Pcs",
            "ordered_quantity": ord_qty,
            "received_quantity": rec_qty,
            "accepted_quantity": acc_qty,
            "rejected_quantity": rej_qty,
            "unit_price": unit_price,
            "tax_percent": tax_pct,
            "tax_amount": line_tax,
            "accepted_value": acc_sub,
            "total_with_gst": line_total,
            "remarks": (it.remarks or "").strip(),
        })

    if getattr(grn, "total_amount", None) and grn.total_amount > 0:
        subtotal = Decimal(str(grn.subtotal or 0))
        total_tax = Decimal(str(grn.tax_amount or 0))
        total_with_gst = Decimal(str(grn.total_amount or 0))

    vendor = grn.vendor
    vendor_addr_parts = [
        getattr(vendor, "address", None),
        getattr(vendor, "city", None),
        getattr(vendor, "state", None),
        getattr(vendor, "pincode", None),
    ]
    vendor_full_address = ", ".join(str(p).strip() for p in vendor_addr_parts if p and str(p).strip())

    ctx = _base_company_context()
    ctx.update({
        "grn": grn,
        "vendor": vendor,
        "vendor_full_address": vendor_full_address,
        "po_number": grn.purchase_order.po_number if grn.purchase_order else None,
        "items_list": items_list,
        "total_ordered": total_ordered,
        "total_received": total_received,
        "total_accepted": total_accepted,
        "total_rejected": total_rejected,
        "subtotal": subtotal,
        "total_tax": total_tax,
        "total_accepted_value": total_with_gst,
        "amount_in_words": amount_to_indian_words(total_with_gst),
        "status_display": grn.get_status_display() if hasattr(grn, "get_status_display") else grn.status,
        "received_by_name": (grn.received_by or "").strip() or _get_user_name(grn.created_by),
    })
    return ctx


def generate_grn_pdf(grn):
    """Generate Goods Receipt Note (GRN) PDF bytes using WeasyPrint."""
    context = build_grn_pdf_context(grn)
    return _render_pdf("pdf/grn.html", context)
