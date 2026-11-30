import { useState, useEffect, FC, ReactNode } from "react";
import { Card, CardContent } from "./ui/card";
import { Button } from "./ui/button";
import { Label } from "./ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import {
  CheckCircle, XCircle, PlusCircle, Package, MapPin, Calendar, Hash, Scale, Banknote,
  Ship, Zap, Wallet, CreditCard, Tag, User, ArrowRight, AlertTriangle, Phone,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { InputField } from "./tools/InputField";
import { CashMovement, Goods, Reservation, ReservationFormData, TABLE_DATA_BASE } from "../data/type";
import { useDispatch, useSelector } from "react-redux";
import { RootState } from "../redux";
import { v4 as uuid } from "uuid";
import { setCashMouvement, setGoods, setReservation } from "../redux/feature/stJude";
import QrCode from "./tools/QrCode";
import { toast } from "react-toastify";
import { Input } from "./ui/input";
import { formeReservationVoid } from "../data/dataVoid";
import Tables from "./tools/TableGoods";
import { findBoat, formatCityName, formatCurrency } from "../Tools/Tools";
import { inputFields } from "./goodsForms";
import { onAddService } from "../data/service";
import ConfirmDialog from "./ConfirmDialog";

interface ReservationFormProps {
  onClose: () => void;
  idReservation: string;
}

// Moyens de paiement proposés
type MoyenPaiement = "banque" | "mvola" | "caisse";
const MOYENS_PAIEMENT: Record<MoyenPaiement, string> = {
  banque: "Banque",
  mvola: "MVola",
  caisse: "Caisse",
};

// Icône affichée à côté de chaque champ dynamique (inputFields). Par défaut : Package
const ICONES_CHAMPS: Record<string, LucideIcon> = {
  goods: Package,
  dateOfGoodsEntry: Calendar,
  quantity: Hash,
  unitWeight: Scale,
  unitPrice: Banknote,
};

const SectionTitle: FC<{ icon: LucideIcon; title: string; subtitle?: string; color?: string }> = ({
  icon: Icon, title, subtitle, color = "bg-primary",
}) => (
  <div className="flex items-center gap-3 mb-4">
    <div className={`h-11 w-11 rounded-full ${color} text-white flex items-center justify-center shrink-0`}>
      <Icon className="h-5 w-5" />
    </div>
    <div>
      <h3 className="text-lg font-semibold text-[#001F3F] leading-tight">{title}</h3>
      {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
    </div>
  </div>
);

const FieldBox: FC<{ icon: LucideIcon; children: ReactNode }> = ({ icon: Icon, children }) => (
  <div className="flex items-start gap-3 rounded-xl border bg-slate-50/70 p-3">
    <div className="h-10 w-10 rounded-full bg-white border text-primary flex items-center justify-center shrink-0 mt-1">
      <Icon className="h-5 w-5" />
    </div>
    <div className="flex-1 min-w-0">{children}</div>
  </div>
);

const StatBox: FC<{ icon: LucideIcon; label: string; value: string; tone?: "blue" | "red" | "green" }> = ({
  icon: Icon, label, value, tone = "blue",
}) => {
  const tones = {
    blue: "bg-blue-50 text-primary",
    red: "bg-red-50 text-red-600",
    green: "bg-green-50 text-green-700",
  };
  return (
    <div className={`flex items-center gap-3 rounded-xl p-4 ${tones[tone]}`}>
      <div className="h-12 w-12 rounded-xl bg-white/80 flex items-center justify-center shrink-0">
        <Icon className="h-6 w-6" />
      </div>
      <div>
        <div className="text-sm text-gray-600">{label}</div>
        <div className="text-2xl font-bold leading-tight">{value}</div>
      </div>
    </div>
  );
};

const LigneInfo: FC<{ icon: LucideIcon; label: string; value: ReactNode; danger?: boolean }> = ({
  icon: Icon, label, value, danger,
}) => (
  <div className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 ${danger ? "bg-red-50 text-red-600" : "bg-slate-50"}`}>
    <span className="flex items-center gap-2 text-sm">
      <Icon className="h-4 w-4" />
      {label}
    </span>
    <span className="font-semibold">{value}</span>
  </div>
);
const ReservationForm: FC<ReservationFormProps> = ({ onClose, idReservation }) => {
  const [currentGoods, setCurrentGoods] = useState<Goods[]>([]);
  const [lotNumber, setLotNumber] = useState("");
  const [errors, setErrors] = useState<{ [key: string]: string }>({});
  const [formData, setFormData] = useState<ReservationFormData>(formeReservationVoid);
  const [priceMode, setPriceMode] = useState<"auto" | "manual">("auto");
  const [paymentMethod, setPaymentMethod] = useState<MoyenPaiement>("caisse");
  const [goodToDeleteId, setGoodToDeleteId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [idCashMouvement] = useState(() => uuid());
  const { trip: trips, boat: allBoat, reservation: allReservation } = useSelector((state: RootState) => state.stJude);
  const currentUser = useSelector((state: RootState) => state.users.currentUser);
  const dispatch = useDispatch();

  const now = new Date();
  const futureTrips = trips.filter((trip) => new Date(trip.depart) > now);

  // ---------- Valeurs calculées ----------
  const priceTotal = currentGoods.reduce((acc, { totalPrice }) => acc + Number(totalPrice), 0);
  const currentWeight = currentGoods.reduce((acc, { totalWeight }) => acc + Number(totalWeight), 0);
  const currentQuantity = currentGoods.reduce((acc, { quantity }) => acc + Number(quantity), 0);
  const amountPaid = Number(formData.amountPaidByClient) || 0;
  const rest = priceTotal - amountPaid;

  const selectedTrip = futureTrips.find(({ id }) => id === formData.tripId);
  const boat = findBoat(selectedTrip?.boatId ?? "", allBoat);

  // Seules les réservations confirmées / terminées occupent de la place
  const weightTrip = formData.tripId
    ? allReservation
        .filter((r) => r.tripId === formData.tripId && (r.status === "CONFIRMEE" || r.status === "TERMINEE"))
        .reduce((acc, r) => acc + Number(r.weight), 0)
    : 0;
  const capacityKg = Number(boat?.capacity || 0) * 1000;
  const remainingKg = capacityKg - (weightTrip + currentWeight);
  const isOverloaded = !!selectedTrip && remainingKg < 0;

  const fmtDate = (d: string) =>
    new Date(d).toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });

  // ---------- Saisie ----------
  const handleInput = (field: keyof ReservationFormData, value: string | number) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: "" }));
  };

  const calculateDerivedValues = () => {
    const { quantity, unitWeight, unitPrice } = formData;
    const totalWeight = quantity && unitWeight ? quantity * unitWeight : 0;
    const totalPrice = quantity && unitPrice ? quantity * unitPrice : 0;
    priceMode === "auto"
      ? setFormData((prev) => ({ ...prev, totalWeight, totalPrice, amountToBePaidByClient: totalPrice }))
      : setFormData((prev) => ({ ...prev, totalWeight }));
  };

  const calculateUnitPrice = () => {
    const { totalPrice, quantity } = formData;
    const unitP = quantity && totalPrice / quantity;
    setFormData((prev) => ({ ...prev, unitPrice: unitP }));
  };

  const payTotal = (total: number) => {
    setFormData((prev) => ({ ...prev, amountPaidByClient: total, rest: 0, paymentStatus: true }));
  };

  const generateLotNumber = () => {
    const prefix =
      formData.cargoType === "fragile" ? "FR" : formData.cargoType === "agricole" ? "AG" : "GN";
    const timestamp = Date.now().toString().slice(-6);
    const random = Math.random().toString(36).substring(2, 4).toUpperCase();
    setLotNumber(`${prefix}${timestamp}${random}`);
  };

  const validateForm = () => {
    const newErrors: { [key: string]: string } = {};
    const requiredFields = [
      "tripId",
      "senderName",
      "senderPhone",
      "senderAddress",
      "recipientName",
      "recipientPhone",
      "recipientAddress",
      "cargoType",
      ...inputFields.filter((f) => f.required).map((f) => f.key),
    ];

    requiredFields.forEach((field) => {
      if (!formData[field as keyof typeof formData]) {
        newErrors[field] = "Ce champ est requis";
      }
    });

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // ---------- Ajout d'une marchandise à la liste ----------
  const onHadlSubmit = () => {
    if (!validateForm()) return;

    const goods: Goods = {
      id: uuid(),
      amountToPay: formData.amountToBePaidByClient,
      embarkDate: formData.dateOfGoodsEntry,
      itemName: formData.goods,
      quantity: formData.quantity,
      totalPrice: formData.totalPrice,
      totalWeight: formData.totalWeight,
      types: formData.cargoType,
      unitPrice: formData.unitPrice,
      unitWeight: formData.unitWeight,
      userId: currentUser?.id ?? "",
      reservationId: idReservation,
      status: false,
      state: "Prévu",
      numberLot: "",
      tripId: formData.tripId,
    };
    setCurrentGoods([...currentGoods, goods]);
  };

  const handleUpdateGood = (updatedGood: Goods) => {
    setCurrentGoods((prevGoods) =>
      prevGoods.map((good) =>
        good.id === updatedGood.id
          ? {
              ...good,
              ...updatedGood,
              totalWeight: updatedGood.quantity * updatedGood.unitWeight,
              totalPrice: updatedGood.quantity * updatedGood.unitPrice,
            }
          : good
      )
    );
  };

  const onDeleteGood = (id: string) => {
    setCurrentGoods((prevGoods) => prevGoods.filter((good) => good.id !== id));
  };

  const requestDeleteGood = (id: string) => setGoodToDeleteId(id);
  const goodToDelete = currentGoods.find((good) => good.id === goodToDeleteId);

  const onReset = () => {
    setFormData(formeReservationVoid);
    setCurrentGoods([]);
    setLotNumber("");
    setErrors({});
  };

  // Enregistrement séquentiel : 1) paiement 2) réservation 3) marchandises
  const onAdd = async () => {
    if (isSaving) return;

    if (!formData.tripId) {
      setErrors((prev) => ({ ...prev, tripId: "Ce champ est requis" }));
      toast.error("Choisissez un voyage.");
      return;
    }
    if (currentGoods.length === 0) {
      toast.error("Ajoutez au moins une marchandise.");
      return;
    }
    if (amountPaid < 0 || amountPaid > priceTotal) {
      toast.error("Le montant payé doit être compris entre 0 et le prix total.");
      return;
    }

    const userId = currentUser?.id ?? "";

    const goodsToSave: Goods[] = currentGoods.map((g) => ({
      ...g,
      tripId: formData.tripId,
      numberLot: g.numberLot || lotNumber,
    }));

    const reservationToSave: Reservation = {
      id: idReservation,
      clientName: formData.senderName,
      clientTel: formData.senderPhone,
      clientAdresse: formData.senderAddress,
      destName: formData.recipientName,
      destTel: formData.recipientPhone,
      destAdresse: formData.recipientAddress,
      status: "EN_ATTENTE",
      date: new Date().toISOString(),
      quantity: currentQuantity,
      weight: currentWeight,
      tripId: formData.tripId,
      amountPaid,
      amountToPay: Math.max(rest, 0),
      paymentStatus: priceTotal > 0 && amountPaid >= priceTotal,
      totalPrice: priceTotal,
      userId,
      idCashMovement: idCashMouvement,
    };

    const cashMovementToSave: CashMovement = {
      id: idCashMouvement,
      designation: `Paiement du client ${formData.senderName} (${MOYENS_PAIEMENT[paymentMethod]})`,
      credit: amountPaid,
      debit: 0,
      type: "credit",
      tripId: formData.tripId,
      userId,
      date: new Date().toISOString(),
    };

    setIsSaving(true);
    try {
      if (amountPaid > 0) {
        const cashResult = await onAddService(TABLE_DATA_BASE.CASHMOVEMENT, cashMovementToSave);
        if (cashResult !== "success") {
          toast.error("Échec de l'enregistrement du paiement (caisse).");
          return;
        }
      }

      const reservationResult = await onAddService(TABLE_DATA_BASE.RESERVATION, reservationToSave);
      if (reservationResult !== "success") {
        toast.error("Échec de l'enregistrement de la réservation.");
        return;
      }

      for (const good of goodsToSave) {
        const goodResult = await onAddService(TABLE_DATA_BASE.GOODS, good);
        if (goodResult !== "success") {
          toast.error(`Échec de l'ajout de la marchandise « ${good.itemName} ».`);
          return;
        }
      }

      dispatch(setGoods(goodsToSave));
      dispatch(setReservation(reservationToSave));
      if (amountPaid > 0) dispatch(setCashMouvement(cashMovementToSave));

      toast.success("Réservation enregistrée (en attente de confirmation).");
      onReset();
      onClose();
    } catch (error) {
      console.error(error);
      toast.error("Une erreur est survenue lors de l'enregistrement.");
    } finally {
      setIsSaving(false);
    }
  };

  // ---------- Effets (calculs de prix / poids) ----------
  useEffect(() => { calculateUnitPrice(); }, [formData.totalPrice]);
  useEffect(() => {
    calculateDerivedValues();
  }, [formData.quantity, formData.unitWeight, formData.unitPrice, formData.totalPrice, priceMode]);
    return (
    <div className="flex fixed items-center justify-center inset-0 flex-col p-2.5 z-50">
      <div className="fixed inset-0 bg-black/50" onClick={() => onClose()}></div>
      <div className="z-50 w-[92%] max-w-6xl space-y-5 overflow-auto bg-slate-100 p-5 rounded-xl max-h-[92vh]">

        {/* ===== En-tête : titre + ligne / date du voyage ===== */}
        <Card className="border-blue-100 bg-gradient-to-r from-blue-50 to-white">
          <CardContent className="pt-6 flex flex-col lg:flex-row gap-4 lg:items-center lg:justify-between">
            <SectionTitle
              icon={Package}
              title="Enregistrement des marchandises"
              subtitle="Saisissez les informations de vos marchandises pour la réservation."
            />
            <div className="rounded-xl bg-blue-100/60 p-3 min-w-[300px] space-y-2">
              <div className="flex items-start gap-2">
                <MapPin className="h-5 w-5 text-primary mt-1 shrink-0" />
                <div className="flex-1 text-sm">
                  <Label className="text-xs text-gray-600">Voyage prévu <span className="text-red-500">*</span></Label>
                  <Select value={formData.tripId} onValueChange={(v) => handleInput("tripId", v)}>
                    <SelectTrigger className="bg-white">
                      <SelectValue placeholder="Choisir un voyage..." />
                    </SelectTrigger>
                    <SelectContent>
                      {futureTrips.map((trip) => (
                        <SelectItem key={trip.id} value={trip.id}>
                          {`${formatCityName(trip.from)} → ${formatCityName(trip.to)} ( ${new Date(trip.depart).toLocaleDateString("fr-FR", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })} )`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.tripId && <span className="text-red-500 text-sm">{errors.tripId}</span>}
                </div>
              </div>
              {selectedTrip && (
                <div className="text-sm pl-7">
                  <div className="flex items-center gap-1 font-semibold text-[#001F3F]">
                    {formatCityName(selectedTrip.from)} <ArrowRight className="h-4 w-4" /> {formatCityName(selectedTrip.to)}
                  </div>
                  <div className="text-gray-600">Date : <b>{fmtDate(selectedTrip.depart)}</b></div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* ===== Saisie de la marchandise ===== */}
        <Card>
          <CardContent className="pt-6 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <FieldBox icon={Package}>
                <Label>Type de marchandise <span className="text-red-500">*</span></Label>
                <Select value={formData.cargoType} onValueChange={(v) => handleInput("cargoType", v)}>
                  <SelectTrigger className="bg-white">
                    <SelectValue placeholder="Choisir un type..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="general">Marchandise générale</SelectItem>
                    <SelectItem value="fragile">Fragile</SelectItem>
                    <SelectItem value="agricole">Agricole</SelectItem>
                  </SelectContent>
                </Select>
                {errors.cargoType && <span className="text-red-500 text-sm">{errors.cargoType}</span>}
              </FieldBox>

              {inputFields.map(({ key, label, type }) => (
                <FieldBox key={key} icon={ICONES_CHAMPS[key] ?? Package}>
                  <InputField
                    label={label}
                    type={type}
                    value={formData[key as keyof typeof formData] || ""}
                    error={errors[key]}
                    onChange={(v) => handleInput(key as keyof ReservationFormData, v)}
                  />
                </FieldBox>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-4 gap-3 items-stretch">
              <StatBox icon={Scale} label="Poids total" value={`${Number(formData.totalWeight || 0)} kg`} />
              <StatBox icon={Banknote} label="Montant à payer par le client" value={formatCurrency(Number(formData.totalPrice) || 0)} />

              <div className="rounded-xl bg-blue-50 p-4 space-y-2">
                <div className="flex items-center gap-2 text-sm text-gray-700">
                  <CreditCard className="h-4 w-4 text-primary" /> Moyen de paiement
                </div>
                <Select value={paymentMethod} onValueChange={(v) => setPaymentMethod(v as MoyenPaiement)}>
                  <SelectTrigger className="bg-white">
                    <SelectValue placeholder="..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="banque">Banque</SelectItem>
                    <SelectItem value="mvola">MVola</SelectItem>
                    <SelectItem value="caisse">Caisse</SelectItem>
                  </SelectContent>
                </Select>
                <Label className="text-xs text-gray-600">Calcul du prix</Label>
                <Select value={priceMode} onValueChange={(v) => setPriceMode(v as "auto" | "manual")}>
                  <SelectTrigger className="bg-white">
                    <SelectValue placeholder="..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="auto">Automatique (quantité × prix unitaire)</SelectItem>
                    <SelectItem value="manual">Saisie du prix total</SelectItem>
                  </SelectContent>
                </Select>
                {priceMode === "manual" && (
                  <Input
                    type="number"
                    placeholder="Prix total (Ar)"
                    value={formData.totalPrice || ""}
                    onChange={(e) => handleInput("totalPrice", Number(e.target.value) || 0)}
                    className="bg-white"
                  />
                )}
              </div>

              <div className="flex flex-col justify-center gap-2 rounded-xl border p-4">
                <Button className="bg-green-700 hover:bg-green-800 text-white" onClick={onHadlSubmit}>
                  <PlusCircle className="w-4 h-4 mr-2" />
                  Ajouter
                </Button>
                <Button variant="outline" onClick={() => onClose()}>
                  <XCircle className="w-4 h-4 mr-2" />
                  Annuler
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* ===== Récapitulatif des marchandises ===== */}
        <Card>
          <CardContent className="pt-6">
            <SectionTitle
              icon={CheckCircle}
              color="bg-green-700"
              title="Récapitulatif des marchandises"
              subtitle="Liste des marchandises ajoutées à cette réservation."
            />
            <div className="overflow-x-auto text-primary">
              <Tables
                currentGoods={currentGoods}
                reservationClient={formData.senderName}
                onUpdateGood={handleUpdateGood}
                onDeleteGoods={requestDeleteGood}
              />
            </div>
            <div className="flex justify-end items-center gap-6 mt-3 pr-2 font-semibold">
              <span>Total général : {currentWeight} kg</span>
              <span className="text-lg text-green-700">{formatCurrency(priceTotal)}</span>
            </div>
          </CardContent>
        </Card>

        {/* ===== Bateau / Actions rapides / Paiement ===== */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Card>
            <CardContent className="pt-6 space-y-3">
              <SectionTitle icon={Ship} title="Informations sur le bateau" />
              {selectedTrip ? (
                <>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#001F3F]">{boat?.name}</span>
                    {boat?.state && (
                      <span className="text-xs rounded-full bg-green-100 text-green-700 px-2 py-0.5">{boat.state}</span>
                    )}
                  </div>
                  <LigneInfo icon={Scale} label="Capacité du bateau" value={`${boat?.capacity ?? 0} T`} />
                  <LigneInfo
                    icon={isOverloaded ? AlertTriangle : Scale}
                    label={isOverloaded ? "Poids restant (dépassement)" : "Poids restant"}
                    value={`${remainingKg.toLocaleString("fr-FR")} kg (${(remainingKg / 1000).toLocaleString("fr-FR")} T)`}
                    danger={isOverloaded}
                  />
                  <LigneInfo
                    icon={Package}
                    label="Poids de cette réservation"
                    value={`${currentWeight.toLocaleString("fr-FR")} kg (${(currentWeight / 1000).toLocaleString("fr-FR")} T)`}
                  />
                  <p className="text-xs text-muted-foreground">
                    Le poids restant tient compte des réservations confirmées uniquement.
                  </p>
                  {isOverloaded && (
                    <p className="text-xs text-red-600">
                      Capacité dépassée : la réservation risque d'être refusée lors de la confirmation.
                    </p>
                  )}
                </>
              ) : (
                <p className="text-sm text-muted-foreground">Choisissez d'abord un voyage.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6 space-y-3">
              <SectionTitle icon={Zap} title="Actions rapides" />
              <Button className="w-full" onClick={() => payTotal(priceTotal)}>
                <CreditCard className="w-4 h-4 mr-2" />
                Payer la totalité
              </Button>
              <Button className="w-full" variant="outline" onClick={generateLotNumber}>
                <Tag className="w-4 h-4 mr-2" />
                Générer étiquette
              </Button>
              <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm">
                Numéro de lot : <span className="font-bold">{lotNumber || "Non généré"}</span>
              </div>
              {lotNumber !== "" && <QrCode idendifiant={lotNumber} />}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6 space-y-3">
              <SectionTitle icon={Wallet} color="bg-green-700" title="Paiement" />
              <LigneInfo icon={Banknote} label="Prix total" value={formatCurrency(priceTotal)} />
              <div className="flex items-center gap-2">
                <Label className="whitespace-nowrap">Montant payé :</Label>
                <Input
                  type="number"
                  min={0}
                  value={formData.amountPaidByClient || ""}
                  onChange={(e) => handleInput("amountPaidByClient", Number(e.target.value) || 0)}
                  className="w-full"
                />
              </div>
              <div className="text-sm">
                Moyen de paiement : <span className="font-medium">{MOYENS_PAIEMENT[paymentMethod]}</span>
              </div>
              {rest >= 0 ? (
                <LigneInfo icon={Wallet} label="Montant restant" value={formatCurrency(rest)} danger={rest > 0} />
              ) : (
                <p className="text-red-600 text-sm">Le montant saisi est supérieur au prix total</p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* ===== Informations sur le client ===== */}
        <Card>
          <CardContent className="pt-6 space-y-5">
            <SectionTitle icon={User} title="Informations sur le client" subtitle="Coordonnées de l'expéditeur et du destinataire." />

            <div>
              <h4 className="font-semibold mb-2 flex items-center gap-2"><User className="h-4 w-4" /> Expéditeur</h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <InputField label="Nom complet" value={formData.senderName} error={errors.senderName} onChange={(v) => handleInput("senderName", v)} />
                <InputField label="Téléphone" value={formData.senderPhone} error={errors.senderPhone} onChange={(v) => handleInput("senderPhone", v)} />
                <InputField label="Adresse" value={formData.senderAddress} error={errors.senderAddress} onChange={(v) => handleInput("senderAddress", v)} />
              </div>
            </div>

            <div>
              <h4 className="font-semibold mb-2 flex items-center gap-2"><Phone className="h-4 w-4" /> Destinataire</h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <InputField label="Nom complet" value={formData.recipientName} error={errors.recipientName} onChange={(v) => handleInput("recipientName", v)} />
                <InputField label="Téléphone" value={formData.recipientPhone} error={errors.recipientPhone} onChange={(v) => handleInput("recipientPhone", v)} />
                <InputField label="Adresse" value={formData.recipientAddress} error={errors.recipientAddress} onChange={(v) => handleInput("recipientAddress", v)} />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* ===== Confirmer ===== */}
        <Button className="w-full px-6 py-6 text-lg rounded-xl" onClick={onAdd} disabled={isSaving}>
          <CheckCircle className="w-5 h-5 mr-2" />
          {isSaving ? "Enregistrement..." : "Confirmer réservation"}
          {!isSaving && <ArrowRight className="w-5 h-5 ml-2" />}
        </Button>
      </div>

      {/* Confirmation avant suppression d'une marchandise */}
      <ConfirmDialog
        open={goodToDeleteId !== null}
        title="Supprimer la marchandise"
        message={`Voulez-vous vraiment supprimer ${goodToDelete?.itemName ? `« ${goodToDelete.itemName} »` : "cette marchandise"} ?`}
        confirmLabel="Oui, supprimer"
        cancelLabel="Non"
        onCancel={() => setGoodToDeleteId(null)}
        onConfirm={() => {
          if (goodToDeleteId) onDeleteGood(goodToDeleteId);
          setGoodToDeleteId(null);
        }}
      />
    </div>
  );
};

export default ReservationForm;