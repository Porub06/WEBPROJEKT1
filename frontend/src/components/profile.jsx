import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/axiosInstance";
import "./profile.css";

export default function Profile() {
    const [profile, setProfile] = useState(null);
    const [name, setName] = useState("");
    const [phone, setPhone] = useState("");
    const [profileImage, setProfileImage] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    const applyProfile = useCallback((data) => {
        setProfile(data);
        setName(data.name ?? "");
        setPhone(data.phone ?? "");
    }, []);

    useEffect(() => {
        let isCurrent = true;

        api.get("/users/profile")
            .then((response) => {
                if (isCurrent) {
                    applyProfile(response.data);
                }
            })
            .catch((requestError) => {
                if (isCurrent) {
                    setError(requestError.response?.data?.error || "Nem sikerült betölteni a profilt.");
                }
            })
            .finally(() => {
                if (isCurrent) {
                    setLoading(false);
                }
            });

        return () => {
            isCurrent = false;
        };
    }, [applyProfile]);

    const loadProfile = async () => {
        setLoading(true);
        setError("");
        try {
            const response = await api.get("/users/profile");
            applyProfile(response.data);
        } catch (requestError) {
            setError(requestError.response?.data?.error || "Nem sikerült betölteni a profilt.");
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        setError("");
        setMessage("");

        if (!name.trim()) {
            setError("A név megadása kötelező.");
            return;
        }

        const formData = new FormData();
        formData.append("name", name.trim());
        formData.append("phone", phone.trim());
        if (profileImage) {
            formData.append("profileimage", profileImage);
        }

        setSaving(true);
        try {
            const response = await api.put("/users/profile", formData, {
                headers: { "Content-Type": "multipart/form-data" },
            });
            setProfile(response.data);
            setName(response.data.name ?? "");
            setPhone(response.data.phone ?? "");
            setProfileImage(null);
            setMessage("A profil adatai sikeresen frissültek.");
        } catch (requestError) {
            setError(requestError.response?.data?.error || "Nem sikerült menteni a profil adatait.");
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <main className="profile-page">
                <p className="profile-status" role="status">Profil betöltése...</p>
            </main>
        );
    }

    if (!profile) {
        return (
            <main className="profile-page">
                <section className="profile-card profile-card--message">
                    <h1>Nem érhető el a profil</h1>
                    <p className="profile-alert profile-alert--error" role="alert">{error}</p>
                    <div className="profile-actions">
                        <button
                            className="profile-button profile-button--secondary"
                            type="button"
                            onClick={() => {
                                setLoading(true);
                                loadProfile();
                            }}
                        >
                            Újrapróbálom
                        </button>
                        <Link className="profile-login-link" to="/login">Bejelentkezés</Link>
                    </div>
                </section>
            </main>
        );
    }

    const imageUrl = profile.profileimage
        ? `${api.defaults.baseURL}/uploads/profile-images/${encodeURIComponent(profile.profileimage)}`
        : "";
    const initials = (profile.name || profile.email || "?")
        .split(/\s+|@/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0].toUpperCase())
        .join("");

    return (
        <main className="profile-page">
            <section className="profile-card">
                <header className="profile-header">
                    <div className="profile-avatar" aria-hidden="true">
                        {imageUrl
                            ? <img src={imageUrl} alt="" />
                            : <span>{initials}</span>}
                    </div>
                    <div>
                        <p className="profile-eyebrow">Személyes fiók</p>
                        <h1>Profilom</h1>
                        <p className="profile-subtitle">Itt tekintheted meg és frissítheted az adataidat.</p>
                    </div>
                </header>

                {error && <p className="profile-alert profile-alert--error" role="alert">{error}</p>}
                {message && <p className="profile-alert profile-alert--success" role="status">{message}</p>}

                <form className="profile-form" onSubmit={handleSubmit}>
                    <div className="profile-field">
                        <label htmlFor="profile-name">Név</label>
                        <input
                            id="profile-name"
                            name="name"
                            type="text"
                            autoComplete="name"
                            value={name}
                            onChange={(event) => setName(event.target.value)}
                            maxLength={100}
                            required
                        />
                    </div>

                    <div className="profile-field">
                        <label htmlFor="profile-email">E-mail-cím</label>
                        <input
                            id="profile-email"
                            type="email"
                            value={profile.email ?? ""}
                            autoComplete="email"
                            readOnly
                        />
                        <span className="profile-hint">Az e-mail-cím nem módosítható itt.</span>
                    </div>

                    <div className="profile-field">
                        <label htmlFor="profile-phone">Telefonszám</label>
                        <input
                            id="profile-phone"
                            name="phone"
                            type="tel"
                            autoComplete="tel"
                            value={phone}
                            onChange={(event) => setPhone(event.target.value)}
                            maxLength={30}
                        />
                    </div>

                    <div className="profile-field">
                        <label htmlFor="profile-image">Profilkép</label>
                        <input
                            id="profile-image"
                            name="profileimage"
                            type="file"
                            accept="image/*"
                            onChange={(event) => setProfileImage(event.target.files?.[0] ?? null)}
                        />
                        <span className="profile-hint">
                            {profileImage ? profileImage.name : "Képformátumú fájl, legfeljebb 5 MB."}
                        </span>
                    </div>

                    <div className="profile-actions">
                        <button className="profile-button" type="submit" disabled={saving}>
                            {saving ? "Mentés..." : "Adatok mentése"}
                        </button>
                    </div>
                </form>
            </section>
        </main>
    );
}
