"""Liste des textes officiels FFBaD intégrés à l'application.

Tous proviennent du « Guide du Badminton » (GdB) publié par la Fédération
Française de Badminton sur https://gdb.ffbad.org. Chaque entrée donne le
chemin du fichier dans l'arborescence du GdB (sans la saison) et le titre
affiché dans l'application.

Pour ajouter ou retirer un texte : modifier cette liste puis relancer
``python telecharger_textes.py``.
"""

SAISON_PAR_DEFAUT = "2026-2027"
URL_GDB = "https://gdb.ffbad.org"

# Texte intégral des règles du jeu, en français, publié par la FFBaD (le
# chapitre 03.00 du GdB ne fait que renvoyer vers ce document).
REGLES_OFFICIELLES = (
    "Règles du jeu",
    "https://echange.ffbad.org/index.php/s/MxWt2qiWBgyK4Kq/download",
    "Règles officielles du badminton (traduction FFBaD des Laws of Badminton BWF)",
    "ReglesOfficiellesBadminton.pdf",
)

# (catégorie, chemin dans le GdB, titre)
SOURCES = [
    # --- Règles du jeu et règlement général ---------------------------------
    ("Règles du jeu", "GDB-03/GUI03.00_VS_ReglesduJeu.pdf", "03.00 Règles du jeu (renvois et règles applicables)"),
    ("Règlement général des compétitions", "GDB-03/GUI03.01/GUI03.01_VS_ReglementGeneralCompetitions.pdf", "03.01 Règlement général des compétitions (RGC)"),
    ("Règlement général des compétitions", "GDB-03/GUI03.01/GUI03.01A01_VS_Invitation.pdf", "03.01.A01 Invitation à une compétition"),
    ("Règlement général des compétitions", "GDB-03/GUI03.01/GUI03.01A02_VS_ReglementParticulier.pdf", "03.01.A02 Règlement particulier d'une compétition"),
    ("Règlement général des compétitions", "GDB-03/GUI03.01/GUI03.01A03_VS_Convocation.pdf", "03.01.A03 Convocation à une compétition"),
    ("Règlement général des compétitions", "GDB-03/GUI03.01/GUI03.01A04_VS_Placement_TdS.pdf", "03.01.A04 Placement des têtes de série et des places vacantes"),
    ("Règlement général des compétitions", "GDB-03/GUI03.01/GUI03.01A05_VS_Distribution_TdS.pdf", "03.01.A05 Distribution des têtes de série et séparation par provenance"),
    ("Règlement général des compétitions", "GDB-03/GUI03.01/GUI03.01A06_VS_Tirage_au_sort.pdf", "03.01.A06 Méthode de tirage au sort des tableaux"),
    ("Règlement général des compétitions", "GDB-03/GUI03.01/GUI03.01A07_VS_Duree_match.pdf", "03.01.A07 Durées moyennes indicatives des matches"),
    ("Règlement général des compétitions", "GDB-03/GUI03.01/GUI03.01A08_VS_Terrain_Poussin.pdf", "03.01.A08 Terrain Poussins"),
    ("Règlement général des compétitions", "GDB-03/GUI03.01/GUI03.01A09_VS_DefinitionCompetition.pdf", "03.01.A09 Définitions des compétitions"),
    ("Règlement général des compétitions", "GDB-03/GUI03.01/GUI03.01A10_VS_InterdictionConseilJeunesJoueurs.pdf", "03.01.A10 Interdiction de conseil aux jeunes joueurs"),
    ("Règlement général des compétitions", "GDB-03/GUI03.01/GUI03.01A12_VS_FormatsTableaux&Competitions.pdf", "03.01.A12 Formats des tableaux et des compétitions"),
    ("Règlement général des compétitions", "GDB-03/GUI03.01/GUI03.01A13_VS_LogicielsCompetitionAgrees.pdf", "03.01.A13 Logiciels compétition agréés"),
    ("Règlement général des compétitions", "GDB-03/GUI03.01/GUI03.01A14_VS_RencontresNocturnes.pdf", "03.01.A14 Rencontres nocturnes"),
    # --- Autres règlements sportifs généraux --------------------------------
    ("Règlements sportifs généraux", "GDB-03/GUI03.02_VS_AutorisationHomologationTournois.pdf", "03.02 Autorisation et homologation des tournois"),
    ("Règlements sportifs généraux", "GDB-03/GUI03.04_VS_ReglementIntegrationResultats.pdf", "03.04 Intégration des résultats"),
    ("Règlements sportifs généraux", "GDB-03/GUI03.06/GUI03.06_VS_ReglementClassement.pdf", "03.06 Règlement du classement des joueurs"),
    ("Règlements sportifs généraux", "GDB-03/GUI03.06/GUI03.06A01_VS_CoefficientsUtilisesCalculClassement.pdf", "03.06.A01 Coefficients du calcul du classement"),
    ("Règlements sportifs généraux", "GDB-03/GUI03.07/GUI03.07_VS_PubliciteTenue.pdf", "03.07 Tenues vestimentaires et publicité"),
    ("Règlements sportifs généraux", "GDB-03/GUI03.07/GUI03.07A01_VS_TenuesChampionnatsdeFrance.pdf", "03.07.A01 Tenues pour les championnats de France individuels"),
    ("Règlements sportifs généraux", "GDB-03/GUI03.08_VS_PubliciteSurfaceJeu.pdf", "03.08 Publicité sur la surface de jeu"),
    ("Règlements sportifs généraux", "GDB-03/GUI03.09_VS_PlateauMiniBad.pdf", "03.09 Plateau MiniBad"),
    ("Règlements sportifs généraux", "GDB-03/GUI03.10_VS_RencontreDepJeunes.pdf", "03.10 Rencontre départementale jeunes"),
    ("Règlements sportifs généraux", "GDB-03/GUI03.11_VS_RencontresPromoBad.pdf", "03.11 Rencontres PromoBad"),
    # --- Statut des joueurs --------------------------------------------------
    ("Statut des joueurs", "GDB-02/GUI02.04/GUI02.04_ADM_InstructionCategorieAge.pdf", "02.04 Catégories d'âge"),
    ("Statut des joueurs", "GDB-02/GUI02.04/GUI02.04A01_ADM_TableauCategorieAge.pdf", "02.04.A01 Tableau des catégories d'âge"),
    ("Statut des joueurs", "GDB-02/GUI02.02/GUI02.02_ADM_StatutEtranger.pdf", "02.02 Statut des joueurs étrangers"),
    ("Statut des joueurs", "GDB-02/GUI02.03_VS_ReglementMutations.pdf", "02.03 Règlement des mutations"),
    # --- Compétitions fédérales ---------------------------------------------
    ("Compétitions fédérales", "GDB-04/GUI04.00/GUI04.00A01_VS_ModaliteCompetition.pdf", "04.00.A01 Compétitions fédérales individuelles : modalités"),
    ("Compétitions fédérales", "GDB-04/GUI04.00/GUI04.00A02_VS_FraisEngagement.pdf", "04.00.A02 Frais d'engagement"),
    ("Compétitions fédérales", "GDB-04/GUI04.01/GUI04.01_VS_SeniorReglement.pdf", "04.01 Championnats de France : règlement"),
    ("Compétitions fédérales", "GDB-04/GUI04.01/GUI04.01A01_VS_SeniorSelection.pdf", "04.01.A01 Championnats de France : règles de sélection"),
    ("Compétitions fédérales", "GDB-04/GUI04.01/GUI04.01A02_VS_SeniorDispositionsSaison.pdf", "04.01.A02 Championnats de France : dispositions de la saison"),
    ("Compétitions fédérales", "GDB-04/GUI04.02/GUI04.02_VS_JeunesReglement.pdf", "04.02 Championnats de France Jeunes : règlement"),
    ("Compétitions fédérales", "GDB-04/GUI04.02/GUI04.02A01_VS_JeuneDispositionsSaison.pdf", "04.02.A01 Championnats de France Jeunes : dispositions de la saison"),
    ("Compétitions fédérales", "GDB-04/GUI04.02/GUI04.02A02_VS_JeunesSelection.pdf", "04.02.A02 Championnats de France Jeunes : règles de sélection"),
    ("Compétitions fédérales", "GDB-04/GUI04.03/GUI04.03_VS_CEJReglement.pdf", "04.03 Circuit Élite Jeunes : règlement"),
    ("Compétitions fédérales", "GDB-04/GUI04.03/GUI04.03A01_VS_CEJBACDispositionsSaison.pdf", "04.03.A01 Circuit Élite Jeunes : dispositions de la saison"),
    ("Compétitions fédérales", "GDB-04/GUI04.03/GUI04.03A02_VS_CEJClassement.pdf", "04.03.A02 Circuit Élite Jeunes : classement"),
    ("Compétitions fédérales", "GDB-04/GUI04.04_VS_BACReglement.pdf", "04.04 Brassage d'Accession CEJ (BAC)"),
    ("Compétitions fédérales", "GDB-04/GUI04.05/GUI04.05_VS_ParabadReglement.pdf", "04.05 Championnats de France Parabadminton : règlement"),
    ("Compétitions fédérales", "GDB-04/GUI04.05/GUI04.05A01_VS_ParabadDispositionsSaison.pdf", "04.05.A01 Championnats de France Parabadminton : dispositions de la saison"),
    ("Compétitions fédérales", "GDB-04/GUI04.06/GUI04.06_VS_VeteransReglement.pdf", "04.06 Championnats de France Vétérans : règlement"),
    ("Compétitions fédérales", "GDB-04/GUI04.06/GUI04.06A01_VS_VeteranDispositionsSaison.pdf", "04.06.A01 Championnats de France Vétérans : dispositions de la saison"),
    ("Compétitions fédérales", "GDB-04/GUI04.07/GUI04.07_VS_IcnReglement.pdf", "04.07 Interclubs nationaux : règlement"),
    ("Compétitions fédérales", "GDB-04/GUI04.07/GUI04.07A01_VS_IcnDispositionsSaison.pdf", "04.07.A01 Interclubs nationaux : dispositions de la saison"),
    ("Compétitions fédérales", "GDB-04/GUI04.07/GUI04.07A02_VS_IcnAmendesSanctions.pdf", "04.07.A02 Interclubs nationaux : amendes et pénalités"),
    ("Compétitions fédérales", "GDB-04/GUI04.07/GUI04.07A04_VS_IcnDeroulementRencontre.pdf", "04.07.A04 Interclubs nationaux : déroulement d'une rencontre"),
    ("Compétitions fédérales", "GDB-04/GUI04.07/GUI04.07A05_VS_IcnModalitesPhasesFinales.pdf", "04.07.A05 Interclubs nationaux : phases finales et barrages"),
    ("Compétitions fédérales", "GDB-04/GUI04.07/GUI04.07A07_VS_IcnModaliteConstitutionDesPoules.pdf", "04.07.A07 Interclubs nationaux : constitution des poules"),
    ("Compétitions fédérales", "GDB-04/GUI04.07/GUI04.07A09_VS_IcnJustificatifsdidentite.pdf", "04.07.A09 Interclubs nationaux : justificatifs d'identité"),
    # --- Discipline, sanctions, conduite ------------------------------------
    ("Discipline et conduite", "GDB-07/GUI07.01/GUI07.01_ADM_ReglementLitige.pdf", "07.01 Examen des réclamations et litiges"),
    ("Discipline et conduite", "GDB-07/GUI07.01/GUI07.01A01_ADM_Droitsdeconsignation.pdf", "07.01.A01 Droits de consignation"),
    ("Discipline et conduite", "GDB-07/GUI07.04/GUI07.04_VS_ReglementCartons.pdf", "07.04 Gestion des cartons et des sanctions"),
    ("Discipline et conduite", "GDB-07/GUI07.05_VS_ReglementForfaits.pdf", "07.05 Gestion des forfaits et des sanctions"),
    ("Discipline et conduite", "GDB-07/GUI07.06_VS_ReglementPenalitesSportives.pdf", "07.06 Règlement cadre des pénalités sportives"),
    ("Discipline et conduite", "GDB-07/GUI07.07_VS_CodeConduiteEntraineurs.pdf", "07.07 Code de conduite des conseillers, entraîneurs et éducateurs"),
    ("Discipline et conduite", "GDB-07/GUI07.08_VS_CodeConduiteJoueurs.pdf", "07.08 Code de conduite des joueurs"),
    ("Discipline et conduite", "GDB-07/GUI07.09_VS_CodeConduiteOfficiels.pdf", "07.09 Code de conduite des officiels techniques"),
    ("Discipline et conduite", "GDB-07/GUI07.12_VS_CharteGestionOfficielsTechniques.pdf", "07.12 Charte et gestion des officiels techniques"),
]
