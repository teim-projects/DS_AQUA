from rest_framework import serializers
from decimal import Decimal
from django.db import transaction
from .models import Vendor, InventoryItem, PurchaseOrder, PurchaseOrderItem, GRN, GRNItem, StockTransaction, DirectSale


def get_user_display_name(user):
    if not user:
        return ""
    full = ""
    if hasattr(user, 'get_full_name') and callable(user.get_full_name):
        try:
            full = user.get_full_name()
        except Exception:
            pass
    if not full:
        full = f"{getattr(user, 'first_name', '')} {getattr(user, 'last_name', '')}".strip()
    return full or getattr(user, 'email', None) or getattr(user, 'mobile_no', None) or str(user)


class VendorSerializer(serializers.ModelSerializer):
    po_count = serializers.SerializerMethodField()
    grn_count = serializers.SerializerMethodField()

    def get_po_count(self, obj):
        return obj.purchase_orders.count()

    def get_grn_count(self, obj):
        return obj.grns.count()

    class Meta:
        model = Vendor
        fields = '__all__'


class InventoryItemSerializer(serializers.ModelSerializer):
    total_stock = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    stock_status = serializers.CharField(read_only=True)
    stock_value = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    product_name = serializers.CharField(source='product.name', read_only=True)

    class Meta:
        model = InventoryItem
        fields = '__all__'


class PurchaseOrderItemSerializer(serializers.ModelSerializer):
    item_details = InventoryItemSerializer(source='item', read_only=True)
    item_name = serializers.CharField(source='item.name', read_only=True)
    item_code = serializers.CharField(source='item.item_code', read_only=True)
    unit = serializers.CharField(source='item.unit', read_only=True)

    class Meta:
        model = PurchaseOrderItem
        fields = '__all__'


class PurchaseOrderSerializer(serializers.ModelSerializer):
    vendor_details = VendorSerializer(source='vendor', read_only=True)
    vendor_name = serializers.CharField(source='vendor.name', read_only=True)
    items = PurchaseOrderItemSerializer(many=True, read_only=True)
    items_data = serializers.ListField(child=serializers.DictField(), write_only=True, required=False)
    created_by_name = serializers.SerializerMethodField()

    def get_created_by_name(self, obj):
        if obj.created_by:
            return get_user_display_name(obj.created_by)
        return "System"

    class Meta:
        model = PurchaseOrder
        fields = '__all__'

    def _sync_po_items(self, po, items_data):
        subtotal = Decimal('0.00')
        tax_amount = Decimal('0.00')
        for it in items_data:
            item_id = it.get('item') or it.get('item_id')
            qty = Decimal(str(it.get('quantity', 1)))
            price = Decimal(str(it.get('unit_price', 0)))
            tax_pct = Decimal(str(it.get('tax_percent', 18) if it.get('tax_percent') is not None else 18))
            line_sub = qty * price
            line_tax = (line_sub * tax_pct / Decimal('100')).quantize(Decimal('0.01'))

            PurchaseOrderItem.objects.create(
                purchase_order=po,
                item_id=item_id,
                quantity=qty,
                unit_price=price,
                tax_percent=tax_pct,
                total_price=line_sub
            )
            subtotal += line_sub
            tax_amount += line_tax

        po.subtotal = subtotal
        po.tax_amount = tax_amount
        po.total_amount = subtotal + tax_amount
        po.save(update_fields=['subtotal', 'tax_amount', 'total_amount'])

    @transaction.atomic
    def create(self, validated_data):
        items_data = validated_data.pop('items_data', None)
        if items_data is None:
            items_data = self.initial_data.get('items_data') or self.initial_data.get('items') or []
        po = PurchaseOrder.objects.create(**validated_data)
        self._sync_po_items(po, items_data)
        return po

    @transaction.atomic
    def update(self, instance, validated_data):
        items_data = validated_data.pop('items_data', None)
        if items_data is None and ('items' in self.initial_data or 'items_data' in self.initial_data):
            items_data = self.initial_data.get('items_data') or self.initial_data.get('items') or []
        for attr, val in validated_data.items():
            setattr(instance, attr, val)
        instance.save()

        if items_data is not None:
            instance.items.all().delete()
            self._sync_po_items(instance, items_data)

        return instance


def _resolve_grn_item_tax_percent(grn_item):
    tax_pct = Decimal(str(grn_item.tax_percent or 0))
    if tax_pct == 0 and getattr(grn_item.grn, 'total_amount', Decimal('0.00')) == 0 and grn_item.po_item_id:
        try:
            return Decimal(str(grn_item.po_item.tax_percent or 0))
        except Exception:
            pass
    return tax_pct


class GRNItemSerializer(serializers.ModelSerializer):
    item_details = InventoryItemSerializer(source='item', read_only=True)
    item_name = serializers.CharField(source='item.name', read_only=True)
    item_code = serializers.CharField(source='item.item_code', read_only=True)
    unit = serializers.CharField(source='item.unit', read_only=True)
    effective_tax_percent = serializers.SerializerMethodField()
    tax_amount = serializers.SerializerMethodField()
    total_with_gst = serializers.SerializerMethodField()

    def get_effective_tax_percent(self, obj):
        return float(_resolve_grn_item_tax_percent(obj))

    def get_tax_amount(self, obj):
        acc_qty = Decimal(str(obj.accepted_quantity or 0))
        price = Decimal(str(obj.unit_price or 0))
        tax_pct = _resolve_grn_item_tax_percent(obj)
        return float(((acc_qty * price) * tax_pct / Decimal('100')).quantize(Decimal('0.01')))

    def get_total_with_gst(self, obj):
        acc_qty = Decimal(str(obj.accepted_quantity or 0))
        price = Decimal(str(obj.unit_price or 0))
        tax_pct = _resolve_grn_item_tax_percent(obj)
        sub = acc_qty * price
        tax = (sub * tax_pct / Decimal('100')).quantize(Decimal('0.01'))
        return float(sub + tax)

    class Meta:
        model = GRNItem
        fields = '__all__'


class GRNSerializer(serializers.ModelSerializer):
    vendor_details = VendorSerializer(source='vendor', read_only=True)
    vendor_name = serializers.CharField(source='vendor.name', read_only=True)
    po_number = serializers.CharField(source='purchase_order.po_number', read_only=True)
    items = GRNItemSerializer(many=True, read_only=True)
    items_data = serializers.ListField(child=serializers.DictField(), write_only=True, required=False)
    created_by_name = serializers.SerializerMethodField()
    effective_subtotal = serializers.SerializerMethodField()
    effective_tax_amount = serializers.SerializerMethodField()
    effective_total_amount = serializers.SerializerMethodField()

    def get_created_by_name(self, obj):
        if obj.created_by:
            return get_user_display_name(obj.created_by)
        return "System"

    def _compute_grn_totals(self, obj):
        sub = Decimal('0.00')
        tax = Decimal('0.00')
        for it in obj.items.all():
            acc_qty = Decimal(str(it.accepted_quantity or 0))
            price = Decimal(str(it.unit_price or 0))
            tax_pct = _resolve_grn_item_tax_percent(it)
            line_sub = acc_qty * price
            sub += line_sub
            tax += (line_sub * tax_pct / Decimal('100')).quantize(Decimal('0.01'))
        return sub, tax, sub + tax

    def get_effective_subtotal(self, obj):
        if obj.total_amount and obj.total_amount > 0:
            return float(obj.subtotal or 0)
        return float(self._compute_grn_totals(obj)[0])

    def get_effective_tax_amount(self, obj):
        if obj.total_amount and obj.total_amount > 0:
            return float(obj.tax_amount or 0)
        return float(self._compute_grn_totals(obj)[1])

    def get_effective_total_amount(self, obj):
        if obj.total_amount and obj.total_amount > 0:
            return float(obj.total_amount or 0)
        return float(self._compute_grn_totals(obj)[2])

    class Meta:
        model = GRN
        fields = '__all__'

    @transaction.atomic
    def create(self, validated_data):
        items_data = validated_data.pop('items_data', None)
        if items_data is None:
            items_data = self.initial_data.get('items_data') or self.initial_data.get('items') or []
        user = self.context.get('request').user if self.context.get('request') else None
        if user and not user.is_anonymous:
            validated_data['created_by'] = user

        grn = GRN.objects.create(**validated_data)

        grn_subtotal = Decimal('0.00')
        grn_tax_amount = Decimal('0.00')

        for it in items_data:
            item_id = it.get('item') or it.get('item_id')
            po_item_id = it.get('po_item') or it.get('po_item_id')
            ordered_qty = Decimal(str(it.get('ordered_quantity', 0)))
            rec_qty = Decimal(str(it.get('received_quantity', 0)))
            acc_qty = Decimal(str(it.get('accepted_quantity', rec_qty)))
            rej_qty = Decimal(str(it.get('rejected_quantity', 0)))
            price = Decimal(str(it.get('unit_price', 0)))
            remarks = it.get('remarks', '')

            po_item_obj = None
            if po_item_id:
                try:
                    po_item_obj = PurchaseOrderItem.objects.get(id=po_item_id)
                except PurchaseOrderItem.DoesNotExist:
                    po_item_obj = None

            if it.get('tax_percent') is not None and str(it.get('tax_percent')).strip() != '':
                tax_pct = Decimal(str(it.get('tax_percent')))
            elif po_item_obj is not None:
                tax_pct = Decimal(str(po_item_obj.tax_percent or 0))
            else:
                tax_pct = Decimal('0.00')

            line_sub = acc_qty * price
            line_tax = (line_sub * tax_pct / Decimal('100')).quantize(Decimal('0.01'))
            grn_subtotal += line_sub
            grn_tax_amount += line_tax

            grn_item = GRNItem.objects.create(
                grn=grn,
                item_id=item_id,
                po_item=po_item_obj,
                ordered_quantity=ordered_qty,
                received_quantity=rec_qty,
                accepted_quantity=acc_qty,
                rejected_quantity=rej_qty,
                unit_price=price,
                tax_percent=tax_pct,
                remarks=remarks
            )

            # Automatically update InventoryItem stock on GRN creation
            inv_item = InventoryItem.objects.select_for_update().get(id=item_id)
            prev_stock = inv_item.available_stock
            new_stock = prev_stock + acc_qty
            inv_item.available_stock = new_stock
            inv_item.save(update_fields=['available_stock', 'updated_at'])

            # Record stock movement transaction
            StockTransaction.objects.create(
                item=inv_item,
                transaction_type='GRN',
                quantity=acc_qty,
                previous_available=prev_stock,
                new_available=new_stock,
                unit_price=price,
                reference_number=grn.grn_number,
                notes=f"Received via GRN #{grn.grn_number}. Inv/Challan: {grn.invoice_number or grn.challan_number or 'N/A'}",
                created_by=user if user and not user.is_anonymous else None
            )

            # Update PO item received quantity if linked
            if po_item_obj:
                po_item_obj.received_quantity += acc_qty
                po_item_obj.save(update_fields=['received_quantity'])

        grn.subtotal = grn_subtotal
        grn.tax_amount = grn_tax_amount
        grn.total_amount = grn_subtotal + grn_tax_amount
        grn.save(update_fields=['subtotal', 'tax_amount', 'total_amount'])

        # Update PO status if linked
        if grn.purchase_order:
            po = grn.purchase_order
            po_items = po.items.all()
            all_received = all(p.received_quantity >= p.quantity for p in po_items) if po_items.exists() else False
            any_received = any(p.received_quantity > 0 for p in po_items) if po_items.exists() else False

            if all_received:
                po.status = 'RECEIVED'
            elif any_received:
                po.status = 'PARTIALLY_RECEIVED'
            po.save(update_fields=['status'])

        return grn


class StockTransactionSerializer(serializers.ModelSerializer):
    item_name = serializers.CharField(source='item.name', read_only=True)
    item_code = serializers.CharField(source='item.item_code', read_only=True)
    item_capacity = serializers.CharField(source='item.capacity', read_only=True, default='')
    item_category = serializers.CharField(source='item.category', read_only=True, default='')
    unit = serializers.CharField(source='item.unit', read_only=True)
    available_stock = serializers.DecimalField(source='item.available_stock', max_digits=12, decimal_places=2, read_only=True)
    transaction_type_display = serializers.CharField(source='get_transaction_type_display', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    created_by_name = serializers.SerializerMethodField()
    technician_name = serializers.SerializerMethodField()
    approved_by_name = serializers.SerializerMethodField()
    technician_mobile = serializers.SerializerMethodField()
    service_number = serializers.CharField(source='service.service_number', read_only=True, default='')
    visit_number = serializers.CharField(source='visit.visit_number', read_only=True, default='')
    project_code = serializers.CharField(source='project.project_code', read_only=True, default='')
    project_id = serializers.PrimaryKeyRelatedField(source='project', read_only=True)
    target_info = serializers.SerializerMethodField()
    issued_quantity = serializers.SerializerMethodField()

    def get_created_by_name(self, obj):
        if obj.created_by:
            return get_user_display_name(obj.created_by)
        return "System"

    def get_technician_name(self, obj):
        if obj.technician:
            return get_user_display_name(obj.technician)
        return ""

    def get_technician_mobile(self, obj):
        if obj.technician:
            return getattr(obj.technician, 'mobile_no', '') or getattr(obj.technician, 'phone', '') or ''
        return ""

    def get_approved_by_name(self, obj):
        if obj.approved_by:
            return get_user_display_name(obj.approved_by)
        return ""

    def get_issued_quantity(self, obj):
        """Calculates total quantity of this item originally issued to the service, visit, or technician"""
        if obj.transaction_type != 'RETURN_STOCK':
            return None

        from django.db.models import Sum

        # 1. Target Service match
        if obj.service_id:
            qs = StockTransaction.objects.filter(
                service_id=obj.service_id,
                item_id=obj.item_id,
                transaction_type='ISSUE_STOCK'
            ).exclude(status='REJECTED')
            total = qs.aggregate(total=Sum('quantity'))['total']
            if total is not None:
                return float(total)

        # 2. Target AMC Visit match
        if obj.visit_id:
            qs = StockTransaction.objects.filter(
                visit_id=obj.visit_id,
                item_id=obj.item_id,
                transaction_type='ISSUE_STOCK'
            ).exclude(status='REJECTED')
            total = qs.aggregate(total=Sum('quantity'))['total']
            if total is not None:
                return float(total)

        # 3. Target Project match
        if obj.project_id:
            qs = StockTransaction.objects.filter(
                project_id=obj.project_id,
                item_id=obj.item_id,
                transaction_type='ISSUE_STOCK'
            ).exclude(status='REJECTED')
            total = qs.aggregate(total=Sum('quantity'))['total']
            if total is not None:
                return float(total)

        # 4. Match by reference number (e.g. ISSUE-TX-42 or job reference)
        if obj.reference_number:
            if str(obj.reference_number).startswith('ISSUE-TX-'):
                try:
                    tx_id = int(str(obj.reference_number).replace('ISSUE-TX-', ''))
                    issue_tx = StockTransaction.objects.filter(id=tx_id, transaction_type='ISSUE_STOCK').first()
                    if issue_tx:
                        return float(issue_tx.quantity)
                except (ValueError, TypeError):
                    pass

            qs = StockTransaction.objects.filter(
                reference_number=obj.reference_number,
                item_id=obj.item_id,
                transaction_type='ISSUE_STOCK'
            ).exclude(status='REJECTED')
            total = qs.aggregate(total=Sum('quantity'))['total']
            if total is not None:
                return float(total)

        # 4. Check if notes has [Issue Ref: #id] or Issue #id
        if obj.notes:
            import re
            m = re.search(r'Issue\s*(?:Ref:)?\s*#(\d+)', obj.notes)
            if m:
                try:
                    tx_id = int(m.group(1))
                    issue_tx = StockTransaction.objects.filter(id=tx_id, transaction_type='ISSUE_STOCK').first()
                    if issue_tx:
                        return float(issue_tx.quantity)
                except (ValueError, TypeError):
                    pass

        # 5. Fallback: technician match for this item
        if obj.technician_id:
            qs = StockTransaction.objects.filter(
                technician_id=obj.technician_id,
                item_id=obj.item_id,
                transaction_type='ISSUE_STOCK'
            ).exclude(status='REJECTED')
            total = qs.aggregate(total=Sum('quantity'))['total']
            if total is not None:
                return float(total)

        return None

    def get_target_info(self, obj):
        if obj.service:
            cust = getattr(obj.service.customer, 'company_name', None) or getattr(obj.service.customer, 'name', '') if obj.service.customer else ""
            return {
                'type': 'SERVICE',
                'id': obj.service.id,
                'number': obj.service.service_number,
                'customer': cust,
                'title': getattr(obj.service, 'description', '') or getattr(obj.service, 'title', '')
            }
        elif obj.visit:
            cust = ""
            customer_obj = obj.visit.customer or (obj.visit.amc_contract.customer if obj.visit.amc_contract else None)
            if customer_obj:
                cust = getattr(customer_obj, 'company_name', None) or getattr(customer_obj, 'name', '')
            return {
                'type': 'AMC_VISIT',
                'id': obj.visit.id,
                'number': obj.visit.visit_number,
                'customer': cust,
                'title': getattr(obj.visit, 'description', '') or getattr(obj.visit, 'purpose', 'Routine AMC Visit')
            }
        elif obj.project:
            cust = ""
            if obj.project.customer:
                cust = getattr(obj.project.customer, 'company_name', None) or getattr(obj.project.customer, 'name', '')
            return {
                'type': 'PROJECT',
                'id': obj.project.id,
                'number': obj.project.project_code or f"PRJ-{obj.project.id}",
                'customer': cust,
                'title': getattr(obj.project, 'project_scope_requirements', '') or f"Project {obj.project.project_code or obj.project.id}"
            }
        return None

    class Meta:
        model = StockTransaction
        fields = '__all__'


class DirectSaleSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(
        max_length=255,
        required=False,
        allow_blank=True,
        allow_null=True,
        default="DS_AQUA",
    )
    item_name = serializers.CharField(source='item.name', read_only=True)
    item_code = serializers.CharField(source='item.item_code', read_only=True)
    item_unit = serializers.CharField(source='item.unit', read_only=True)
    item_available_stock = serializers.DecimalField(
        source='item.available_stock',
        max_digits=12,
        decimal_places=2,
        read_only=True
    )
    customer_code = serializers.CharField(source='customer.customer_code', read_only=True, default='')
    payment_mode_display = serializers.CharField(source='get_payment_mode_display', read_only=True)
    created_by_name = serializers.SerializerMethodField()

    def get_created_by_name(self, obj):
        if obj.created_by:
            return get_user_display_name(obj.created_by)
        return "System"

    def validate(self, attrs):
        is_existing = attrs.get(
            'is_existing_customer',
            getattr(self.instance, 'is_existing_customer', False)
        )
        customer = attrs.get('customer', getattr(self.instance, 'customer', None))
        raw_name = attrs.get('customer_name')
        name = (raw_name if raw_name is not None else getattr(self.instance, 'customer_name', '') or '').strip()

        if is_existing and not customer and not name:
            raise serializers.ValidationError({
                'customer': 'Please select an existing customer.'
            })

        if customer and not name:
            name = (
                getattr(customer, 'name', None)
                or getattr(customer, 'contact_person', None)
                or 'DS_AQUA'
            )

        if not name:
            name = 'DS_AQUA'

        attrs['customer_name'] = name

        if customer and not attrs.get('contact_number') and not getattr(self.instance, 'contact_number', None):
            attrs['contact_number'] = getattr(customer, 'contact_number', '') or ''

        qty = attrs.get('quantity', getattr(self.instance, 'quantity', None))
        if qty is None or Decimal(str(qty)) <= 0:
            raise serializers.ValidationError({
                'quantity': 'Quantity must be greater than 0.'
            })

        price = attrs.get('unit_price', getattr(self.instance, 'unit_price', Decimal('0.00')))
        if price is not None and Decimal(str(price)) < 0:
            raise serializers.ValidationError({
                'unit_price': 'Unit price cannot be negative.'
            })

        return attrs

    class Meta:
        model = DirectSale
        fields = '__all__'
        read_only_fields = ('id', 'sale_number', 'total_amount', 'created_by', 'created_at', 'updated_at')

