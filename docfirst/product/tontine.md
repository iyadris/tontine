# Tontine — ce que je veux

Pour un mois donné.

Ce qui est vendu, c'est un lien vers l'application web. Pas une application mobile à installer.

L'application ne détient pas l'argent. L'argent reste sur le Mobile Money du trésorier, ou part à la banque quand il le décide. L'application tient le cahier du mois, visible par tout le monde.

## Le bot WhatsApp

Un collaborateur travaille sur le bot en ce moment.

WhatsApp sert d'application de notification. Le membre ne répond pas par WhatsApp.

- À l'inscription, le bot peut lui écrire.
- Il informe des activités de la tontine.
- Il envoie le lien vers l'application web.
- Il envoie les autres notifications.
- Le membre ouvre le lien et agit dans l'application web.

Le lien est personnel. Il est lié au numéro du membre, le même que WhatsApp et que Mobile Money. Il ouvre le mois en cours et l'action du moment, pas une page d'accueil.

## Le mois, avant les paiements

Avant que quelqu'un cotise, le mois est ouvert et visible :

- le montant à envoyer ;
- la date limite ;
- le ou les bénéficiaires du tour ;
- les caisses ouvertes ce mois-là.

Un paiement nomme sa caisse. Les caisses ne se mélangent pas.

- Tour : la cotisation dont un membre reçoit le lot.
- Boisson : la collation.
- Naissance : bb, la cotisation pour un bébé.
- Banque : l'argent que le trésorier sort du Mobile Money pour le déposer.

## Cotisations

- Les membres envoient leurs contributions, MoMo ou Orange Money, dans l'application web.
- L'argent arrive sur le Mobile Money du trésorier. Pas sur un compte de l'application.
- Le membre joint la référence du transfert. Sans référence, le paiement reste « envoyé » et ne peut pas passer à « encaissé ».
- Le trésorier reçoit les cotisations.
- Il valide et notifie les réceptions. À voir : la validation, c'est lui qui rapproche la référence sur son Mobile Money. Plus tard, si un lien marchand confirme l'arrivée, « encaissé » devient automatique.
- Le membre voit trois statuts : envoyé, encaissé, lu.
  - Envoyé : il a lancé le paiement et donné la référence.
  - Encaissé : l'argent est bien arrivé (MoMo ou Orange Money). C'est ce statut qui compte pour le mois.
  - Lu : le trésorier a vu. Ça ne remplace pas « encaissé ».
- Chaque membre voit le même mois : qui a envoyé, qui est encaissé, qui ne l'a pas encore fait. Seul le trésorier change un statut.
- Passé la date limite, le bot renvoie le lien à ceux qui ne sont pas « encaissé ».

## Sorties

- Le trésorier paie le ou les membres bénéficiaires de la tontine.
- Il paie aussi pour d'autres activités : naissance (bb), boisson.
- Chaque sortie a une référence et les mêmes statuts, dans l'autre sens. Le bénéficiaire voit : envoyé par le trésorier, encaissé sur son Mobile Money, accusé.
- Le trésorier décide de verser l'argent à la banque. Le dépôt est une sortie, avec sa preuve, visible de tous. Rien ne part à la banque tout seul.

## Fin du mois

Le bot envoie un lien de clôture. Tout le monde y voit, pour chaque caisse : encaissé, versé, reste. Le reste du tour suit la règle du groupe : distribué, reporté au mois suivant, ou déposé à la banque.

---

*Copie de référence — canon : `iyadris-marchand/tontine.md`.*
