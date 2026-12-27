# Family Recipes

A private recipe collection for one family. Signed-in family members read recipes and write their own.

## Language

**Family member**:
A person the family has let in by adding their email address. Only family members can see or write **Recipes**. Anyone else who signs in sees that they have no access yet.
_Avoid_: User, guest, member

**Recipe**:
A dish a family member has written down, with ingredients and instructions. Only its creator can change or delete it.
_Avoid_: Dish, entry

**Portions**:
How many portions a **Recipe** makes as written, a whole number such as 4. A **Recipe** may leave it out, and then it says nothing about how many it makes. A count of pieces, such as 20 buns, is not portions.
_Avoid_: Servings, yield, persons, people

**Category**:
One label from a fixed list the family shares, such as fish or dessert, that says what kind of dish a **Recipe** is. Each belongs to either **Main ingredient** or **Dish type**. A **Recipe** can have any number of categories from each, including none, and family members cannot invent new ones.
_Avoid_: Tag, label

**Main ingredient**:
The group of **Categories** that says what a dish is mainly built on, not every ingredient in it: meat, poultry, fish, shellfish or vegetarian. Vegetarian means no meat, poultry, fish or shellfish at all.
_Avoid_: Protein, raw material

**Dish type**:
The group of **Categories** that says what kind of dish it is: breakfast, starter, main course, dessert, snack, baking, side or drink. Lunch and dinner are both a main course.
_Avoid_: Meal, course, type

**Recipe import**:
Filling in a new **Recipe** from a photo of a recipe or a link to a recipe web page, translated into Swedish with Swedish kitchen measures, with suggested **Categories**. It only fills in the form: nothing is saved until the **Family member** reviews it, adjusts it and saves.
_Avoid_: Scan, AI import, auto-create

**Recipe image**:
The single image that shows a **Recipe** on its card and detail page. A **Recipe** has at most one, and it can be added, replaced or removed without touching the rest of the **Recipe**. It is either a photo a **Family member** added or an **AI-generated image**, and the **Recipe** remembers which.
_Avoid_: Picture, photo, thumbnail, attachment

**AI-generated image**:
A **Recipe image** that AI made from the **Recipe**'s title, ingredients and instructions, because a **Family member** asked for one. It shows what the dish might look like, not how it turned out, so the recipe page says it is AI-generated; the recipe cards do not. Replacing it with a photo removes that label.
_Avoid_: AI photo, generated photo, fake image

**Favourite**:
A **Recipe** a **Family member** has marked so they can find it again quickly. It is private: only they see their own favourites, and marking or unmarking one tells no other family member anything, with no counts, names or notifications.
_Avoid_: Like, bookmark, saved recipe
